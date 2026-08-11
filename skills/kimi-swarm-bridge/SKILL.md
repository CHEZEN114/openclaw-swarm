---
name: kimi-swarm-bridge
version: "1.0.0"
description: "混合架构桥接 — Kimi K3 API 做 Orchestrator (任务拆解+调度)，OpenClaw 做 Executor (本地执行)"
author: agent_created
trigger_when:
  - 任务复杂度超过 OpenClaw 本地编排能力
  - 需要高质量任务分解（PARL 训练过的调度智能）
  - 用户要求接近 Kimi Agent Swarm 的效果
  - OpenClaw swarm-orchestrator 自检发现分解质量不足
---

# Kimi Swarm Bridge

## 架构

```
用户需求
    |
    v
[Kimi K3 API] -- Orchestrator (大脑)
    |-- 理解任务
    |-- PARL 训练过的任务拆解
    |-- 生成子任务清单 (JSON)
    |-- 调度决策
    |
    v
[OpenClaw Gateway] -- Executor (手脚)
    |-- 接收子任务清单
    |-- 用 SubAgent 并行执行
    |-- 本地文件操作 / 浏览器 / Shell
    |-- 结果写入共享 Memory
    |
    v
[Kimi K3 API] -- Synthesizer (合成器)
    |-- 读取所有子 Agent 结果
    |-- 合并 + 质量检查
    |-- 生成最终交付
```

## 分工逻辑

| 环节 | 负责 | 原因 |
|------|------|------|
| 任务拆解 | Kimi K3 | PARL 训练过的调度智能，优于 prompt 工程 |
| 子任务执行 | OpenClaw SubAgent | 本地文件操作、浏览器、Shell 是 OpenClaw 强项 |
| 结果合成 | Kimi K3 | 大 context 窗口 + 长文本合成能力 |
| 质量审查 | Kimi K3 | 独立视角，避免 OpenClaw 的"自我确认偏误" |

## 使用前提

1. OpenClaw 已安装并运行（Gateway 在 127.0.0.1:18789）
2. 拥有 Kimi API Key（从 platform.moonshot.cn 获取）
3. Node.js >= 22
4. 已安装 swarm-orchestrator skill

## 配置

在 OpenClaw 的配置文件中添加 Kimi API 凭据：

```json
{
  "skills": {
    "kimi-swarm-bridge": {
      "api_key": "<你的 Kimi API Key>",
      "model": "kimi-k3",
      "base_url": "https://api.moonshot.cn/v1",
      "max_subtasks": 15,
      "execution_timeout": 600,
      "auto_synthesize": true
    }
  }
}
```

或通过环境变量：

```bash
export KIMI_API_KEY=<你的 API Key>
export KIMI_MODEL=kimi-k3
```

## 工作流程

### 1. 用户提交任务

用户向 OpenClaw 发送复杂任务，如：
> "帮我做一个预约系统网站，包含登录、预约表单、后台管理"

### 2. Bridge 拦截并调用 Kimi K3

bridge.js 拦截任务，调用 Kimi K3 API 的 `/chat/completions` 接口，使用专门的 Orchestrator prompt：

```json
{
  "model": "kimi-k3",
  "messages": [
    {
      "role": "system",
      "content": "你是任务分解专家。将用户任务拆解为可独立执行的子任务清单..."
    },
    {
      "role": "user",
      "content": "帮我做一个预约系统网站，包含登录、预约表单、后台管理"
    }
  ],
  "response_format": { "type": "json_object" }
}
```

### 3. Kimi K3 返回子任务清单

Kimi K3 返回结构化的 JSON 子任务清单（含依赖关系、推荐模型、输出格式）。

### 4. Bridge 转换为 OpenClaw SubAgent 调用

bridge.js 将 JSON 清单转换为 OpenClaw 的 `subagent.delegate()` 调用：

```javascript
for (const batch of taskPlan.batches) {
  const promises = batch.subtask_ids.map(id => {
    const subtask = taskPlan.subtasks.find(s => s.id === id);
    return openclaw.subagent.delegate({
      task: subtask.description,
      model: subtask.recommended_model,
      skills: subtask.recommended_skills,
      timeout: 300
    });
  });
  const results = await Promise.all(promises);
  // 写入共享 Memory
  await openclaw.memory.write(`swarm-${taskId}/batch-${batch.batch_id}`, results);
}
```

### 5. 子 Agent 并行执行

OpenClaw 的 SubAgent 按批次并行执行，利用本地能力：
- 文件读写
- 浏览器自动化
- Shell 命令
- 代码执行

### 6. Bridge 调用 Kimi K3 合成结果

所有子任务完成后，bridge.js 将结果摘要发送给 Kimi K3 做最终合成：

```json
{
  "model": "kimi-k3",
  "messages": [
    {
      "role": "system",
      "content": "你是结果合成专家。将以下子任务结果合并为完整交付物..."
    },
    {
      "role": "user",
      "content": "<所有子任务结果摘要>"
    }
  ]
}
```

### 7. 返回最终结果

合成后的最终交付物返回给用户，包含：
- 完整代码项目
- 过程文件
- 执行报告

## 成本估算

| 环节 | Token 消耗 | 预估费用 |
|------|-----------|----------|
| Kimi K3 任务拆解 | ~3K input + ~2K output | ~0.03 USD |
| 10 个 SubAgent 执行 | ~50K total | ~0.50 USD |
| Kimi K3 结果合成 | ~10K input + ~5K output | ~0.10 USD |
| **总计** | ~70K | **~0.63 USD** |

相比 Kimi Agent Swarm 原生方案（数美元/任务），混合架构成本降低约 80%。

## 降级策略

如果 Kimi API 不可用或超时：

1. **降级到本地编排** — 自动切换到 swarm-orchestrator skill 的本地 prompt 分解
2. **部分降级** — 如果合成阶段 Kimi 不可用，用 OpenClaw 本地模型做合成
3. **缓存** — 相似任务的任务分解结果缓存 1 小时，避免重复调用

## 安全考虑

- Kimi API 只接收任务描述，不接触本地文件内容
- 子任务执行结果只发送摘要（每项 < 200 字）给 Kimi 合成
- 敏感文件路径、API 密钥等信息在发送前自动脱敏
- 用户可配置 `redact_patterns` 自定义脱敏规则
