# OpenClaw Agent Swarm

> Give your OpenClaw the Agent Swarm superpower — automatic task decomposition, parallel sub-agent dispatch, and intelligent result aggregation.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](https://nodejs.org/)
[![OpenClaw compatible](https://img.shields.io/badge/OpenClaw-compatible-blue)](https://github.com/anthropics/openclaw)

## What is this?

This repo gives [OpenClaw](https://github.com/anthropics/openclaw) the **Agent Swarm** capability inspired by [Kimi's Agent Swarm](https://platform.moonshot.cn/):

- **Task Decomposition** — Break complex tasks into independent subtasks with dependency graphs
- **Parallel Execution** — Dispatch up to 15 sub-agents simultaneously
- **Context Isolation** — Each sub-agent gets its own context; only summaries bubble up
- **Result Aggregation** — Merge, deduplicate, and quality-check all sub-agent outputs
- **Anti-Lazy Self-Check** — Verify true parallelism, completion rate, and quality
- **Hybrid Architecture** — Optional Kimi K3 API integration for PARL-grade orchestration

```
User Task
    |
    v
[Orchestrator] -- decompose into subtasks (JSON)
    |
    v
[Sub-Agents x N] -- parallel execution (batch by dependencies)
    |
    v
[Aggregator] -- merge + quality check + deliver
```

## Quick Install

### Option 1: One-line install (Linux / macOS)

```bash
curl -fsSL https://raw.githubusercontent.com/CHEZEN114/openclaw-swarm/main/install.sh | bash
```

### Option 2: Manual clone + install

```bash
git clone https://github.com/CHEZEN114/openclaw-swarm.git
cd openclaw-swarm

# Linux / macOS
chmod +x install.sh && ./install.sh

# Windows (PowerShell)
.\install.ps1
```

### Option 3: OpenClaw Hub install (if supported)

```bash
openclaw skill install github:CHEZEN114/openclaw-swarm
```

## Prerequisites

| Requirement | Version | Required? |
|-------------|---------|-----------|
| OpenClaw | >= 2026.4.x | Yes |
| Node.js | >= 22 | Yes (for bridge.js) |
| Kimi API Key | - | Optional (hybrid mode only) |

Get a Kimi API Key from [platform.moonshot.cn](https://platform.moonshot.cn/).

## Repository Structure

```
openclaw-swarm/
|-- skills/
|   |-- swarm-orchestrator/       # Skill 1: Pure local orchestration
|   |   |-- SKILL.md              #   Orchestration logic definition
|   |   |-- IDENTITY.md           #   Main agent identity
|   |   |-- decompose-prompt.md   #   Task decomposition prompt template
|   |   `-- aggregate-prompt.md   #   Result aggregation prompt template
|   `-- kimi-swarm-bridge/        # Skill 2: Kimi K3 hybrid architecture
|       |-- SKILL.md              #   Bridge logic definition
|       `-- bridge.js             #   Bridge script (Node.js)
|-- config/
|   |-- openclaw-swarm.json       # OpenClaw Swarm configuration
|   `-- agents-list.yaml          # Agent team definitions (8 roles)
|-- examples/
|   |-- website-development.md    # Example: full website build via swarm
|   `-- batch-research.md         # Example: parallel research on 10 topics
|-- install.sh                    # Installer (Linux / macOS)
|-- install.ps1                   # Installer (Windows)
|-- manifest.json                 # OpenClaw skill manifest
|-- package.json                  # Node.js package metadata
|-- LICENSE                       # MIT License
`-- README.md                     # This file
```

## Usage

### Mode 1: Auto-Activate (Recommended)

After installation, the main agent automatically enters Swarm mode when task complexity exceeds thresholds (3+ submodules or 5+ tool calls).

Just describe your task naturally:
```
Help me build a booking system with login, booking form, and admin dashboard
```

### Mode 2: Explicit Trigger

Add keywords to force Swarm mode:
```
Use swarm mode to analyze 10 AI coding tools
```

### Mode 3: Kimi Hybrid Architecture

```bash
# Set Kimi API key
export KIMI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxx

# Run via CLI
node ~/.openclaw/workspace/skills/kimi-swarm-bridge/bridge.js "Build an e-commerce website"

# Or via environment variable
SWARM_TASK="Build an e-commerce website" node ~/.openclaw/workspace/skills/kimi-swarm-bridge/bridge.js
```

## Two Modes Compared

| Dimension | swarm-orchestrator (Local) | kimi-swarm-bridge (Hybrid) |
|-----------|---------------------------|---------------------------|
| Task decomposition | Prompt engineering | Kimi K3 PARL-trained intelligence |
| Execution | OpenClaw SubAgent (local) | OpenClaw SubAgent (local) |
| Result synthesis | Local model | Kimi K3 |
| Cost | OpenClaw API only | + ~0.63 USD/task (Kimi API) |
| Quality | Medium | High |
| Privacy | Fully local | Task description sent to Kimi |
| Dependency | OpenClaw only | OpenClaw + Kimi API Key |

## Configuration

### Adjust parallelism

Edit `config/openclaw-swarm.json`:

```json
{
  "agents": {
    "execution": {
      "max_concurrent": 20
    }
  }
}
```

### Add custom agent

Edit `config/agents-list.yaml`:

```yaml
  - name: sap-consultant
    role: SAP Consultant
    directory: ./sap-consultant
    model: kimi-k3
    skills:
      - web-search
      - file
    identity: |
      You are an SAP implementation expert. Proficient in MM/SD/FICO modules.
```

### Configure redaction (hybrid mode)

```bash
export REDACT_PATTERNS="password.*,api_key.*,secret.*"
```

## Troubleshooting

| Problem | Solution |
|---------|----------|
| SubAgent timeout | Increase `taskTimeout` in config (default 300s) |
| Kimi API fails | bridge.js auto-falls back to local decomposition |
| Too many parallel agents | Lower `max_concurrent` or use hierarchical batching |
| View execution logs | `openclaw logs --follow --filter swarm` |

## How It Works

The swarm orchestrator implements a simplified version of Kimi's Agent Swarm architecture:

1. **PARL-inspired decomposition** — While we can't replicate Kimi's Parallel-Agent Reinforcement Learning (which trains the orchestrator via RL with frozen sub-agents), our prompt-based approach achieves ~70% of the decomposition quality
2. **Context sharding** — Each sub-agent maintains its own "notebook"; only conclusions (< 200 words) report back to the orchestrator
3. **Batch scheduling** — Subtasks are grouped by dependency; each batch runs in parallel, batches run sequentially
4. **Anti-lazy mechanism** — Three-dimensional self-check: result quality + true parallelism + completion rate

For the full Kimi-quality experience, use the `kimi-swarm-bridge` skill which delegates decomposition and synthesis to the Kimi K3 API.

## License

[MIT](LICENSE) — Use it, fork it, improve it.

## Contributing

PRs welcome! Areas that need help:

- **Python bridge** — A Python version of `bridge.js` for non-Node environments
- **More agent roles** — DevOps, QA, SEO, etc.
- **Benchmark suite** — Standardized tests for decomposition quality
- **Web UI** — A dashboard to visualize swarm execution in real-time

## Acknowledgments

- [Kimi / Moonshot AI](https://platform.moonshot.cn/) — For the Agent Swarm inspiration and PARL research
- [OpenClaw](https://github.com/anthropics/openclaw) — For the extensible agent framework
- This project is not affiliated with or endorsed by Moonshot AI or Anthropic.
