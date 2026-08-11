# 任务分解 Prompt 模板

## 使用方法

主 Agent 收到复杂任务后，用以下 prompt 引导自己进行任务分解。将 `<USER_TASK>` 替换为用户原始需求。

---

## Prompt

你是一个任务分解专家。你的工作是将一个复杂任务拆解为可独立执行的子任务。

### 用户任务
<USER_TASK>

### 分解要求

1. 识别任务中的所有独立模块
2. 为每个模块创建一个子任务
3. 标注子任务之间的依赖关系
4. 为每个子任务指定推荐的模型和技能
5. 设定优先级（关键路径上的任务优先）

### 输出格式

请输出以下 JSON 结构（不要输出其他内容）：

```json
{
  "task_id": "swarm-<auto>",
  "goal": "<用户目标的简短描述>",
  "total_subtasks": <数量>,
  "estimated_time_minutes": <预计分钟>,
  "subtasks": [
    {
      "id": "st-001",
      "name": "<简洁的子任务名称>",
      "description": "<详细描述，让子 Agent 不需要额外上下文就能理解>",
      "dependencies": [],
      "priority": "high",
      "estimated_tools": 3,
      "output_format": "file",
      "output_path": "./output/swarm-<task_id>/st-001/<filename>",
      "recommended_model": "deepseek-v4-flash",
      "recommended_skills": ["web-search", "fetch"]
    }
  ],
  "batches": [
    {
      "batch_id": 1,
      "subtask_ids": ["st-001", "st-003", "st-005"],
      "reason": "无依赖，可全部并行"
    },
    {
      "batch_id": 2,
      "subtask_ids": ["st-002", "st-004"],
      "reason": "依赖 Batch 1 结果",
      "depends_on_batch": 1
    }
  ]
}
```

### 分解原则

- **独立性**: 子任务之间的依赖越少越好。如果两个子任务必须串行，合并为一个。
- **粒度**: 每个子任务可被单个 Agent 在 2-5 分钟内完成。太大就继续拆，太小就合并。
- **完整性**: 所有子任务完成后，合在一起必须完整回答用户的原始需求。
- **可执行性**: 子任务描述必须自包含——子 Agent 不需要追问就能开始执行。

### 常见任务的分解模板

#### 网站开发
```
st-001: 需求分析与 PRD 撰写 (output: prd.md)
st-002: 页面结构设计 (output: structure.json) [depends: st-001]
st-003: 样式开发 (output: styles.css) [depends: st-002]
st-004: 交互逻辑开发 (output: script.js) [depends: st-002]
st-005: 后端 API 开发 (output: api.js) [depends: st-001]
st-006: 数据库设计 (output: schema.sql) [depends: st-001]
st-007: 集成测试 (output: test-report.md) [depends: st-003, st-004, st-005, st-006]
st-008: 部署文档 (output: deploy.md) [depends: st-007]
```

#### 批量研究
```
st-001~st-N: 每个子 Agent 负责一个研究方向 (全部并行)
st-N+1: 结果汇总与交叉验证 [depends: st-001~st-N]
st-N+2: 报告撰写 [depends: st-N+1]
```

#### 代码重构
```
st-001: 代码结构分析 (output: analysis.md)
st-002~st-N: 每个子 Agent 重构一个模块 [depends: st-001]
st-N+1: 集成测试 [depends: st-002~st-N]
st-N+2: 重构报告 [depends: st-N+1]
```
