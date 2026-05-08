#!/usr/bin/env node
// SwarmAgents CLI — npm entry point
// Installed as `swarm` command via npm package @poliedrosoftware/swarm-agents-skills

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const cmd = args[0];
const opts = args.slice(1);

function showHelp() {
  console.log(`
\u001b[36mSwarmAgents CLI — Agent Orchestration for Claude Code\u001b[0m

\u001b[33mUsage:\u001b[0m
  swarm init              Initialize a SwarmAgents workspace
  swarm status            Show workspace health dashboard
  swarm skills list       List available technology skill packs
  swarm skills update     Update skill packs to latest versions
  swarm --version         Show version
  swarm --help            Show this help

\u001b[33mDocs:\u001b[0m https://poliedrosoftware.github.io/swarm-agents-skills/
\u001b[33mWiki:\u001b[0m https://github.com/PoliedroSoftware/swarm-agents-skills/wiki
`);
}

function showVersion() {
  const pkg = require('./package.json');
  console.log(`SwarmAgents v${pkg.version}`);
}

function initWorkspace() {
  const cwd = process.cwd();
  console.log('\u001b[36mInitializing SwarmAgents workspace...\u001b[0m\n');

  const dirs = [
    '.claude/agents',
    '.claude/skills/swarm-dispatch',
    '.claude/skills/swarm-orchestrate',
    '.claude/commands',
    '.claude/memory',
    '.swarm-reports',
    'skills',
    'contracts',
  ];

  for (const dir of dirs) {
    const full = path.join(cwd, dir);
    if (!fs.existsSync(full)) {
      fs.mkdirSync(full, { recursive: true });
      console.log(`  \u001b[32m✓\u001b[0m Created ${dir}/`);
    } else {
      console.log(`  \u001b[90m-\u001b[0m ${dir}/ (exists)`);
    }
  }

  // Copy template files from package
  const pkgDir = path.dirname(require.resolve('./package.json'));
  const templatesDir = path.join(pkgDir, 'templates');

  if (fs.existsSync(templatesDir)) {
    copyDir(templatesDir, path.join(cwd, '.claude'));
    console.log('  \u001b[32m✓\u001b[0m Copied agent templates');
  }

  // Copy skill packs
  const skillsDir = path.join(pkgDir, 'skills');
  const targetSkills = path.join(cwd, 'skills');
  if (fs.existsSync(skillsDir) && skillsDir !== targetSkills) {
    for (const file of fs.readdirSync(skillsDir)) {
      const src = path.join(skillsDir, file);
      const dst = path.join(targetSkills, file);
      if (fs.statSync(src).isFile()) {
        fs.copyFileSync(src, dst);
      }
    }
    console.log('  \u001b[32m✓\u001b[0m Copied skill packs');
  }

  // Create workspace manifest if missing
  const manifest = path.join(cwd, 'swarmagents.workspace.json');
  if (!fs.existsSync(manifest)) {
    const template = {
      "$schema": "https://swarmagents.dev/schema/workspace.json",
      "name": path.basename(cwd),
      "version": "0.1.0",
      "github": { "owner": "", "repo": "" },
      "contracts": { "openapi": "contracts/api.openapi.yaml" },
      "projects": [],
      "policies": {
        "breakingChangeBehavior": "pause-and-ask",
        "approvalGate": "risky-only",
        "memoryWriters": ["planner", "final-reviewer", "security-reviewer"]
      }
    };
    fs.writeFileSync(manifest, JSON.stringify(template, null, 2));
    console.log('  \u001b[32m✓\u001b[0m Created swarmagents.workspace.json');
  }

  console.log('\n\u001b[32mWorkspace initialized!\u001b[0m');
  console.log('  Run \u001b[33m/swarm-plan "describe your feature"\u001b[0m inside Claude Code to start.\n');
}

function copyDir(src, dst) {
  if (!fs.existsSync(dst)) fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

function listSkills() {
  const pkgDir = path.dirname(require.resolve('./package.json'));
  const skillsDir = path.join(pkgDir, 'skills');
  if (!fs.existsSync(skillsDir)) {
    console.log('No skill packs found.');
    return;
  }
  console.log('\u001b[36mAvailable skill packs:\u001b[0m\n');
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const hasSkill = fs.existsSync(path.join(skillsDir, entry.name, 'SKILL.md'));
      console.log(`  \u001b[${hasSkill ? '32m✓' : '33m○'} ${entry.name}\u001b[0m${hasSkill ? '' : ' (placeholder)'}`);
    }
  }
}

// Dispatch
switch (cmd) {
  case 'init': return initWorkspace();
  case 'status': console.log('\u001b[33mRun /swarm-status inside Claude Code for health dashboard.\u001b[0m'); break;
  case 'skills':
    if (opts[0] === 'list') listSkills();
    else console.log('Usage: swarm skills list | swarm skills update');
    break;
  case '--version': case '-v': showVersion(); break;
  case '--help': case '-h': default: showHelp(); break;
}
