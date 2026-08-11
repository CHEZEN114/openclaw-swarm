# Example: Batch Research via Swarm

## Task

> "Research and compare 10 AI coding tools — features, pricing, strengths, weaknesses, and best use cases"

## Swarm Decomposition

The orchestrator decomposes this into 12 subtasks:

### Batch 1 (Parallel — 10 independent research agents)

| Subtask | Agent | Research Target |
|---------|-------|----------------|
| st-001 | researcher | GitHub Copilot |
| st-002 | researcher | Cursor |
| st-003 | researcher | Claude Code |
| st-004 | researcher | Codeium |
| st-005 | researcher | Tabnine |
| st-006 | researcher | Amazon Q Developer |
| st-007 | researcher | CodeWhisperer |
| st-008 | researcher | Replit AI |
| st-009 | researcher | Sourcegraph Cody |
| st-010 | researcher | v0 by Vercel |

Each researcher agent:
- Searches the web for features, pricing, reviews
- Returns a structured brief (< 500 words)
- Outputs to `output/swarm-xxx/st-00X/brief.md`

### Batch 2 (Sequential — synthesis)

| Subtask | Agent | Output | Depends on |
|---------|-------|--------|------------|
| st-011 | data-analyst | `comparison-table.md` | st-001 ~ st-010 |
| st-012 | writer | `final-report.md` | st-011 |

## Execution Timeline

```
Time 0s         120s        240s        300s
  |---------------|-----------|-----------|
  
  Batch 1: [10 researchers in parallel]
                              |
  Batch 2:          [st-011: comparison]
                              |
                     [st-012: report]
```

**Total time**: ~5 minutes (vs ~50 minutes sequential — **10x speedup**)

## Using Kimi Hybrid Mode

```bash
export KIMI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxx

SWARM_TASK="Research and compare 10 AI coding tools" \
  node ~/.openclaw/workspace/skills/kimi-swarm-bridge/bridge.js
```

Kimi K3's PARL-trained orchestrator may produce a smarter decomposition — for example:
- Grouping tools by category (IDE plugins vs standalone editors vs cloud platforms)
- Adding a dedicated agent for pricing comparison across all tools
- Adding a critic agent to cross-verify claims from different sources

## Expected Output

```
output/
`-- swarm-1700000000000/
    |-- task-plan.json
    |-- results.json
    |-- synthesis.json
    |-- st-001/brief.md        # GitHub Copilot
    |-- st-002/brief.md        # Cursor
    |-- ...
    |-- st-010/brief.md        # v0 by Vercel
    |-- comparison-table.md    # Side-by-side comparison
    `-- final-report.md        # Full analysis report
```

## Customizing

### Add more tools to research

Simply include them in the task description:
```
Research and compare 15 AI coding tools: GitHub Copilot, Cursor, Claude Code, Codeium, Tabnine, Amazon Q Developer, Replit AI, Sourcegraph Cody, v0, Bolt.new, Lovable, Devin, OpenHands, Aider, and Continue.dev
```

The orchestrator will create 15 parallel research agents (within the 15-subtask limit).

### Change the research focus

```
Use swarm mode to research 10 AI coding tools, focusing on: enterprise pricing, SOC2 compliance, and on-premise deployment options
```

Each researcher agent will incorporate these focus areas into their briefs.
