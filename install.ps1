# OpenClaw Agent Swarm Installer (Windows PowerShell)
# Usage: .\install.ps1 [-OpenClawDir "$env:USERPROFILE\.openclaw"]

param(
    [string]$OpenClawDir = "$env:USERPROFILE\.openclaw"
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$WorkspaceDir = Join-Path $OpenClawDir "workspace"
$SkillsDir = Join-Path $WorkspaceDir "skills"

Write-Host "========================================" -ForegroundColor Green
Write-Host "  OpenClaw Agent Swarm Installer" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "OpenClaw dir:  $OpenClawDir"
Write-Host "Workspace dir: $WorkspaceDir"
Write-Host "Skills dir:    $SkillsDir"
Write-Host ""

# Check OpenClaw installation
if (-not (Test-Path $OpenClawDir)) {
    Write-Host "Warning: OpenClaw directory not found at $OpenClawDir" -ForegroundColor Yellow
    Write-Host "Creating directory structure..." -ForegroundColor Yellow
    New-Item -ItemType Directory -Path $SkillsDir -Force | Out-Null
}

# Step 1: Install skills
Write-Host "[1/4] Installing skills..." -ForegroundColor Green

New-Item -ItemType Directory -Path "$SkillsDir\swarm-orchestrator" -Force | Out-Null
Copy-Item -Path "$ScriptDir\skills\swarm-orchestrator\*" -Destination "$SkillsDir\swarm-orchestrator\" -Recurse -Force
Write-Host "  + swarm-orchestrator skill installed"

New-Item -ItemType Directory -Path "$SkillsDir\kimi-swarm-bridge" -Force | Out-Null
Copy-Item -Path "$ScriptDir\skills\kimi-swarm-bridge\*" -Destination "$SkillsDir\kimi-swarm-bridge\" -Recurse -Force
Write-Host "  + kimi-swarm-bridge skill installed"

# Step 2: Install agent team config
Write-Host "[2/4] Installing agent team config..." -ForegroundColor Green

$AgentsListPath = Join-Path $WorkspaceDir "agents.list"
if (Test-Path $AgentsListPath) {
    Write-Host "  Found existing agents.list, backing up..." -ForegroundColor Yellow
    $timestamp = [int](Get-Date -UFormat %s)
    Copy-Item -Path $AgentsListPath -Destination "$AgentsListPath.bak.$timestamp"
}
Copy-Item -Path "$ScriptDir\config\agents-list.yaml" -Destination $AgentsListPath -Force
Write-Host "  + agents.list installed"

# Create agent directories
$agents = @("orchestrator", "frontend-dev", "backend-dev", "ui-designer", "researcher", "writer", "data-analyst", "critic")
foreach ($agent in $agents) {
    New-Item -ItemType Directory -Path (Join-Path $WorkspaceDir $agent) -Force | Out-Null
}
Copy-Item -Path "$SkillsDir\swarm-orchestrator\IDENTITY.md" -Destination (Join-Path $WorkspaceDir "orchestrator\IDENTITY.md") -Force
Write-Host "  + Agent directories created (8 roles)"

# Step 3: Merge OpenClaw config
Write-Host "[3/4] Merging OpenClaw configuration..." -ForegroundColor Green

$OpenClawConfig = Join-Path $OpenClawDir "openclaw.json"
if (Test-Path $OpenClawConfig) {
    Write-Host "  Found existing openclaw.json, backing up..." -ForegroundColor Yellow
    $timestamp = [int](Get-Date -UFormat %s)
    Copy-Item -Path $OpenClawConfig -Destination "$OpenClawConfig.bak.$timestamp"
    Write-Host "  Please manually merge config\openclaw-swarm.json into your openclaw.json" -ForegroundColor Yellow
    Write-Host "  Backup saved at: $OpenClawConfig.bak.*" -ForegroundColor Yellow
} else {
    Copy-Item -Path "$ScriptDir\config\openclaw-swarm.json" -Destination $OpenClawConfig -Force
    Write-Host "  + openclaw.json created"
}

# Step 4: Check Kimi API key
Write-Host "[4/4] Checking Kimi API key..." -ForegroundColor Green

if (-not $env:KIMI_API_KEY) {
    Write-Host "  KIMI_API_KEY not set. Hybrid mode will use fallback (local decomposition)." -ForegroundColor Yellow
    Write-Host "  To enable Kimi K3 hybrid mode:" -ForegroundColor Yellow
    Write-Host "    `$env:KIMI_API_KEY = 'sk-xxxxxxxxxxxxxxxxxxxx'" -ForegroundColor Yellow
} else {
    Write-Host "  KIMI_API_KEY is set. Hybrid mode ready." -ForegroundColor Green
}

# Done
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  Installation Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:"
Write-Host "  1. Restart OpenClaw gateway:  openclaw gateway restart"
Write-Host "  2. Verify skills loaded:      openclaw skills list | findstr swarm"
Write-Host "  3. Verify agents registered:  openclaw agents list"
Write-Host "  4. Test swarm mode:"
Write-Host "     openclaw agent --message 'Build a simple website with homepage and login' --thinking high"
Write-Host ""
Write-Host "For Kimi hybrid mode:"
Write-Host "  `$env:KIMI_API_KEY = 'sk-xxxxxxxxxxxxxxxxxxxx'"
Write-Host "  `$env:SWARM_TASK = 'Build an e-commerce website'"
Write-Host "  node $SkillsDir\kimi-swarm-bridge\bridge.js"
Write-Host ""
