#!/usr/bin/env node

/**
 * kimi-swarm-bridge.js
 * Kimi K3 API (Orchestrator) + OpenClaw (Executor) 混合架构桥接脚本
 *
 * 工作流:
 * 1. 接收用户任务
 * 2. 调用 Kimi K3 API 做任务分解
 * 3. 将子任务清单转换为 OpenClaw SubAgent 调用
 * 4. 并行执行子任务
 * 5. 调用 Kimi K3 API 做结果合成
 * 6. 返回最终交付物
 */

const http = require('http');
const https = require('https');
const { URL } = require('url');
const fs = require('fs');
const path = require('path');

// ============================================================
// 配置
// ============================================================

const CONFIG = {
  kimi: {
    apiKey: process.env.KIMI_API_KEY || '',
    model: process.env.KIMI_MODEL || 'kimi-k3',
    baseUrl: process.env.KIMI_BASE_URL || 'https://api.moonshot.cn/v1',
    maxTokens: 4096,
    temperature: 0.3,
  },
  openclaw: {
    gatewayUrl: process.env.OPENCLAW_GATEWAY_URL || 'http://127.0.0.1:18789',
    maxConcurrent: parseInt(process.env.MAX_CONCURRENT || '15', 10),
    taskTimeout: parseInt(process.env.TASK_TIMEOUT || '300', 10), // 5 min per subtask
  },
  output: {
    baseDir: process.env.OUTPUT_DIR || './output',
    redactPatterns: (process.env.REDACT_PATTERNS || '').split(',').filter(Boolean),
  },
};

// ============================================================
// Kimi K3 API 调用
// ============================================================

/**
 * 调用 Kimi K3 Chat Completions API
 */
async function callKimi(messages, options = {}) {
  const url = new URL('/chat/completions', CONFIG.kimi.baseUrl);

  const body = JSON.stringify({
    model: options.model || CONFIG.kimi.model,
    messages,
    max_tokens: options.maxTokens || CONFIG.kimi.maxTokens,
    temperature: options.temperature ?? CONFIG.kimi.temperature,
    response_format: options.jsonMode ? { type: 'json_object' } : undefined,
  });

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${CONFIG.kimi.apiKey}`,
    },
    body,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Kimi API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ============================================================
// Orchestrator: 任务分解
// ============================================================

const ORCHESTRATOR_SYSTEM_PROMPT = `你是 Agent Swarm 的编排器（Orchestrator）。

你的工作是将用户任务拆解为可独立执行的子任务清单。

规则:
1. 识别所有可并行的独立子任务
2. 标注子任务之间的依赖关系
3. 为每个子任务推荐执行模型和所需技能
4. 按依赖关系分批，无依赖的任务放第一批
5. 最多 15 个子任务，超过时合并相似任务
6. 每个子任务可被单个 Agent 在 2-5 分钟内完成

输出 JSON 格式:
{
  "goal": "用户目标简述",
  "total_subtasks": 8,
  "estimated_time_minutes": 10,
  "subtasks": [
    {
      "id": "st-001",
      "name": "子任务名称",
      "description": "详细描述，子 Agent 不需要额外上下文就能理解",
      "dependencies": [],
      "priority": "high",
      "output_format": "file",
      "output_path": "output/st-001/result.md",
      "recommended_model": "deepseek-v4-flash",
      "recommended_skills": ["web-search"]
    }
  ],
  "batches": [
    { "batch_id": 1, "subtask_ids": ["st-001", "st-003"], "reason": "无依赖" },
    { "batch_id": 2, "subtask_ids": ["st-002"], "depends_on_batch": 1, "reason": "依赖 st-001" }
  ]
}`;

async function decomposeTask(userTask) {
  console.log('[Bridge] 调用 Kimi K3 进行任务分解...');

  const result = await callKimi([
    { role: 'system', content: ORCHESTRATOR_SYSTEM_PROMPT },
    { role: 'user', content: userTask },
  ], { jsonMode: true, maxTokens: 4096 });

  const plan = JSON.parse(result);
  console.log(`[Bridge] 任务分解完成: ${plan.total_subtasks} 个子任务, ${plan.estimated_time_minutes} 分钟`);
  console.log(`[Bridge] 批次: ${plan.batches.length} 批`);

  return plan;
}

// ============================================================
// OpenClaw SubAgent 执行
// ============================================================

/**
 * 通过 OpenClaw Gateway 的 JSON-RPC 接口派发子任务
 */
async function delegateToSubagent(subtask, contextSummary = '') {
  const url = new URL('/rpc', CONFIG.openclaw.gatewayUrl);

  const rpcBody = JSON.stringify({
    jsonrpc: '2.0',
    id: `subtask-${subtask.id}`,
    method: 'agent.delegate',
    params: {
      task: subtask.description,
      context: contextSummary,
      model: subtask.recommended_model || 'auto',
      skills: subtask.recommended_skills || [],
      timeout: CONFIG.openclaw.taskTimeout,
      output_path: subtask.output_path,
    },
  });

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: rpcBody,
  });

  if (!response.ok) {
    throw new Error(`OpenClaw delegate error ${response.status}`);
  }

  const data = await response.json();
  return {
    subtask_id: subtask.id,
    subtask_name: subtask.name,
    status: 'completed',
    result_summary: truncate(data.result?.summary || data.result || '', 200),
    output_path: subtask.output_path,
    duration_seconds: data.duration || 0,
  };
}

/**
 * 按批次并行执行子任务
 */
async function executeBatches(plan) {
  const allResults = [];
  const batchSummaries = {};

  for (const batch of plan.batches) {
    console.log(`[Bridge] 执行 Batch ${batch.batch_id}: ${batch.subtask_ids.join(', ')}`);

    // 构建上下文摘要（依赖批次的结果）
    let contextSummary = '';
    if (batch.depends_on_batch) {
      contextSummary = batchSummaries[batch.depends_on_batch] || '';
    }

    // 并行派发当前批次的所有子任务
    const subtasks = batch.subtask_ids
      .map(id => plan.subtasks.find(s => s.id === id))
      .filter(Boolean);

    const promises = subtasks.map(st =>
      delegateToSubagent(st, contextSummary)
        .catch(err => ({
          subtask_id: st.id,
          subtask_name: st.name,
          status: 'failed',
          error: err.message,
        }))
    );

    const results = await Promise.all(promises);
    allResults.push(...results);

    // 保存批次摘要供下一批使用
    batchSummaries[batch.batch_id] = results
      .map(r => `${r.subtask_id}: ${r.result_summary || r.error}`)
      .join('\n');

    console.log(`[Bridge] Batch ${batch.batch_id} 完成: ${results.filter(r => r.status === 'completed').length}/${results.length} 成功`);
  }

  return allResults;
}

// ============================================================
// Synthesizer: 结果合成
// ============================================================

const SYNTHESIZER_SYSTEM_PROMPT = `你是 Agent Swarm 的结果合成器。

你的工作是将多个子 Agent 的执行结果合并为一份完整的交付物。

步骤:
1. 完整性检查 — 所有子任务输出合在一起是否完整回答用户需求
2. 一致性检查 — 不同子任务输出之间是否有冲突
3. 去重合并 — 合并重复内容
4. 格式统一 — 统一文件命名、代码风格
5. 生成最终报告

输出 JSON 格式:
{
  "status": "completed|partial|failed",
  "completion_rate": 0.875,
  "deliverables": [
    { "type": "file", "path": "output/index.html", "description": "网站首页" }
  ],
  "summary": "最终交付物摘要",
  "issues": [],
  "quality_score": 0.9
}`;

async function synthesizeResults(userTask, results) {
  console.log('[Bridge] 调用 Kimi K3 进行结果合成...');

  const resultsSummary = results.map(r =>
    `## ${r.subtask_id}: ${r.subtask_name}\n状态: ${r.status}\n${r.result_summary || r.error || ''}\n输出: ${r.output_path || 'N/A'}`
  ).join('\n\n');

  const result = await callKimi([
    { role: 'system', content: SYNTHESIZER_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `## 原始任务\n${userTask}\n\n## 子任务执行结果\n${resultsSummary}`,
    },
  ], { jsonMode: true, maxTokens: 4096 });

  return JSON.parse(result);
}

// ============================================================
// 降级策略
// ============================================================

async function fallbackLocalDecompose(userTask) {
  console.log('[Bridge] 降级到本地任务分解...');

  // 简单的本地分解逻辑
  return {
    goal: userTask,
    total_subtasks: 1,
    estimated_time_minutes: 5,
    subtasks: [{
      id: 'st-001',
      name: '直接执行',
      description: userTask,
      dependencies: [],
      priority: 'high',
      output_format: 'text',
      output_path: 'output/st-001/result.md',
      recommended_model: 'auto',
      recommended_skills: [],
    }],
    batches: [{ batch_id: 1, subtask_ids: ['st-001'], reason: '降级模式' }],
  };
}

// ============================================================
// 工具函数
// ============================================================

function truncate(str, maxLen) {
  if (typeof str !== 'string') return String(str).slice(0, maxLen);
  return str.length > maxLen ? str.slice(0, maxLen) + '...' : str;
}

function redactSensitive(text) {
  let redacted = text;
  for (const pattern of CONFIG.output.redactPatterns) {
    const regex = new RegExp(pattern, 'g');
    redacted = redacted.replace(regex, '[REDACTED]');
  }
  return redacted;
}

function generateTaskId() {
  return `swarm-${Date.now()}`;
}

// ============================================================
// 主流程
// ============================================================

async function run(userTask) {
  const taskId = generateTaskId();
  const startTime = Date.now();

  console.log(`[Bridge] === Swarm 任务开始 ===`);
  console.log(`[Bridge] Task ID: ${taskId}`);
  console.log(`[Bridge] 用户任务: ${userTask.slice(0, 100)}...`);

  // 创建输出目录
  const taskDir = path.join(CONFIG.output.baseDir, taskId);
  fs.mkdirSync(taskDir, { recursive: true });

  // Step 1: 任务分解（Kimi K3）
  let plan;
  try {
    plan = await decomposeTask(userTask);
  } catch (err) {
    console.error(`[Bridge] Kimi 分解失败: ${err.message}`);
    console.log('[Bridge] 降级到本地分解...');
    plan = await fallbackLocalDecompose(userTask);
  }

  // 保存分解结果
  fs.writeFileSync(
    path.join(taskDir, 'task-plan.json'),
    JSON.stringify(plan, null, 2)
  );

  // Step 2: 并行执行（OpenClaw SubAgent）
  const results = await executeBatches(plan);

  // 保存执行结果
  fs.writeFileSync(
    path.join(taskDir, 'results.json'),
    JSON.stringify(results, null, 2)
  );

  // Step 3: 结果合成（Kimi K3）
  let synthesis;
  try {
    synthesis = await synthesizeResults(userTask, results);
  } catch (err) {
    console.error(`[Bridge] Kimi 合成失败: ${err.message}`);
    synthesis = {
      status: 'partial',
      completion_rate: results.filter(r => r.status === 'completed').length / results.length,
      deliverables: results.map(r => ({ type: r.output_format, path: r.output_path, description: r.subtask_name })),
      summary: 'Kimi 合成不可用，返回原始结果',
      issues: [`合成失败: ${err.message}`],
      quality_score: 0.5,
    };
  }

  // 保存合成结果
  fs.writeFileSync(
    path.join(taskDir, 'synthesis.json'),
    JSON.stringify(synthesis, null, 2)
  );

  const duration = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`[Bridge] === Swarm 任务完成 ===`);
  console.log(`[Bridge] 耗时: ${duration}s`);
  console.log(`[Bridge] 状态: ${synthesis.status}`);
  console.log(`[Bridge] 完成率: ${(synthesis.completion_rate * 100).toFixed(0)}%`);
  console.log(`[Bridge] 输出目录: ${taskDir}`);

  return { taskId, plan, results, synthesis, duration, taskDir };
}

// ============================================================
// CLI 入口
// ============================================================

if (require.main === module) {
  const userTask = process.argv[2] || process.env.SWARM_TASK;

  if (!userTask) {
    console.error('Usage: node bridge.js "<任务描述>"');
    console.error('   or: SWARM_TASK="<任务描述>" node bridge.js');
    process.exit(1);
  }

  if (!CONFIG.kimi.apiKey) {
    console.warn('[Bridge] 警告: 未设置 KIMI_API_KEY，将使用降级模式');
  }

  run(userTask)
    .then(({ taskId, synthesis, taskDir }) => {
      console.log('\n=== 最终结果 ===');
      console.log(JSON.stringify(synthesis, null, 2));
      console.log(`\n输出目录: ${taskDir}`);
    })
    .catch(err => {
      console.error('[Bridge] 致命错误:', err);
      process.exit(1);
    });
}

module.exports = { run, decomposeTask, executeBatches, synthesizeResults };
