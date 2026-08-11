# Example: Website Development via Swarm

## Task

> "Build a booking system website with user login, booking form, and admin dashboard"

## Swarm Decomposition

The orchestrator automatically decomposes this into 8 subtasks:

### Batch 1 (Parallel — no dependencies)

| Subtask | Agent | Output |
|---------|-------|--------|
| st-001: Requirements analysis & PRD | writer | `prd.md` |
| st-002: Database schema design | backend-dev | `schema.sql` |
| st-005: Backend API development | backend-dev | `api.js` |
| st-006: UI/UX wireframe | ui-designer | `wireframe.png` |

### Batch 2 (Parallel — depends on Batch 1)

| Subtask | Agent | Output | Depends on |
|---------|-------|--------|------------|
| st-003: Styles development | frontend-dev | `styles.css` | st-002, st-006 |
| st-004: Frontend interaction logic | frontend-dev | `script.js` | st-002, st-006 |

### Batch 3 (Sequential — final)

| Subtask | Agent | Output | Depends on |
|---------|-------|--------|------------|
| st-007: Integration testing | critic | `test-report.md` | st-003, st-004, st-005 |
| st-008: Deployment documentation | writer | `deploy.md` | st-007 |

## Execution Timeline

```
Time 0s    60s    120s   180s   240s   300s
  |--------|--------|--------|--------|--------|
  
  Batch 1: [st-001] [st-002] [st-005] [st-006]  ← 4 agents in parallel
                                        |
  Batch 2:               [st-003] [st-004]       ← 2 agents in parallel
                                        |
  Batch 3:                         [st-007]      ← 1 agent (testing)
                                        |
                                   [st-008]       ← 1 agent (docs)
```

**Total time**: ~5 minutes (vs ~25 minutes sequential — **5x speedup**)

## Using Kimi Hybrid Mode

For higher quality decomposition:

```bash
export KIMI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxx

node ~/.openclaw/workspace/skills/kimi-swarm-bridge/bridge.js \
  "Build a booking system website with user login, booking form, and admin dashboard"
```

Kimi K3 will:
1. Decompose the task using its PARL-trained orchestration intelligence
2. Return a structured JSON task plan
3. OpenClaw sub-agents execute in parallel
4. Kimi K3 synthesizes the final result

**Cost**: ~$0.63 for this task (vs several dollars on Kimi native Agent Swarm)

## Expected Output

```
output/
`-- swarm-1700000000000/
    |-- task-plan.json          # Decomposition plan
    |-- results.json            # Execution results
    |-- synthesis.json          # Final synthesis
    |-- prd.md                  # Product requirements doc
    |-- schema.sql              # Database schema
    |-- api.js                  # Backend API
    |-- wireframe.png           # UI wireframe
    |-- styles.css              # Frontend styles
    |-- script.js               # Frontend logic
    |-- test-report.md          # Integration test results
    `-- deploy.md               # Deployment guide
```
