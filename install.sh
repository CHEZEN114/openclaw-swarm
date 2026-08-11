#!/usr/bin/env bash
#
# OpenClaw Agent Swarm Installer (Linux / macOS)
# Usage: ./install.sh [--openclaw-dir ~/.openclaw]
#
set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Defaults
OPENCLAW_DIR="${HOME}/.openclaw"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Parse args
while [[ $# -gt 0 ]]; do
  case $1 in
    --openclaw-dir)
      OPENCLAW_DIR="$2"
      shift 2
      ;;
    --help)
      echo "Usage: ./install.sh [--openclaw-dir ~/.openclaw]"
      exit 0
      ;;
    *)
      echo -e "${RED}Unknown option: $1${NC}"
      exit 1
      ;;
  esac
done

WORKSPACE_DIR="${OPENCLAW_DIR}/workspace"
SKILLS_DIR="${WORKSPACE_DIR}/skills"

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  OpenClaw Agent Swarm Installer${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "OpenClaw dir:  ${OPENCLAW_DIR}"
echo "Workspace dir: ${WORKSPACE_DIR}"
echo "Skills dir:    ${SKILLS_DIR}"
echo ""

# Check OpenClaw installation
if [ ! -d "${OPENCLAW_DIR}" ]; then
  echo -e "${YELLOW}Warning: OpenClaw directory not found at ${OPENCLAW_DIR}${NC}"
  echo -e "${YELLOW}Creating directory structure...${NC}"
  mkdir -p "${SKILLS_DIR}"
fi

# Step 1: Install skills
echo -e "${GREEN}[1/4] Installing skills...${NC}"

mkdir -p "${SKILLS_DIR}/swarm-orchestrator"
cp -r "${SCRIPT_DIR}/skills/swarm-orchestrator/"* "${SKILLS_DIR}/swarm-orchestrator/"
echo "  + swarm-orchestrator skill installed"

mkdir -p "${SKILLS_DIR}/kimi-swarm-bridge"
cp -r "${SCRIPT_DIR}/skills/kimi-swarm-bridge/"* "${SKILLS_DIR}/kimi-swarm-bridge/"
echo "  + kimi-swarm-bridge skill installed"

# Step 2: Install agent team config
echo -e "${GREEN}[2/4] Installing agent team config...${NC}"

if [ -f "${WORKSPACE_DIR}/agents.list" ]; then
  echo -e "${YELLOW}  Found existing agents.list, backing up...${NC}"
  cp "${WORKSPACE_DIR}/agents.list" "${WORKSPACE_DIR}/agents.list.bak.$(date +%s)"
fi
cp "${SCRIPT_DIR}/config/agents-list.yaml" "${WORKSPACE_DIR}/agents.list"
echo "  + agents.list installed"

# Create agent directories
for agent in orchestrator frontend-dev backend-dev ui-designer researcher writer data-analyst critic; do
  mkdir -p "${WORKSPACE_DIR}/${agent}"
done
cp "${SKILLS_DIR}/swarm-orchestrator/IDENTITY.md" "${WORKSPACE_DIR}/orchestrator/IDENTITY.md"
echo "  + Agent directories created (8 roles)"

# Step 3: Merge OpenClaw config
echo -e "${GREEN}[3/4] Merging OpenClaw configuration...${NC}"

OPENCLAW_CONFIG="${OPENCLAW_DIR}/openclaw.json"
if [ -f "${OPENCLAW_CONFIG}" ]; then
  echo -e "${YELLOW}  Found existing openclaw.json, backing up...${NC}"
  cp "${OPENCLAW_CONFIG}" "${OPENCLAW_CONFIG}.bak.$(date +%s)"
  echo -e "${YELLOW}  Please manually merge config/openclaw-swarm.json into your openclaw.json${NC}"
  echo -e "${YELLOW}  Backup saved at: ${OPENCLAW_CONFIG}.bak.*${NC}"
else
  cp "${SCRIPT_DIR}/config/openclaw-swarm.json" "${OPENCLAW_CONFIG}"
  echo "  + openclaw.json created"
fi

# Step 4: Check Kimi API key
echo -e "${GREEN}[4/4] Checking Kimi API key...${NC}"

if [ -z "${KIMI_API_KEY:-}" ]; then
  echo -e "${YELLOW}  KIMI_API_KEY not set. Hybrid mode will use fallback (local decomposition).${NC}"
  echo -e "${YELLOW}  To enable Kimi K3 hybrid mode:${NC}"
  echo -e "${YELLOW}    export KIMI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxx${NC}"
else
  echo -e "${GREEN}  KIMI_API_KEY is set. Hybrid mode ready.${NC}"
fi

# Done
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Installation Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Next steps:"
echo "  1. Restart OpenClaw gateway:  openclaw gateway restart"
echo "  2. Verify skills loaded:      openclaw skills list | grep swarm"
echo "  3. Verify agents registered:  openclaw agents list"
echo "  4. Test swarm mode:"
echo "     openclaw agent --message 'Build a simple website with homepage and login' --thinking high"
echo ""
echo "For Kimi hybrid mode:"
echo "  export KIMI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxx"
echo "  SWARM_TASK='Build an e-commerce website' node ${SKILLS_DIR}/kimi-swarm-bridge/bridge.js"
echo ""
