# SwarmAgents Skills

Reusable skill packs for the SwarmAgents framework. Each skill pack provides agent instructions, code patterns, and conventions for a specific technology stack.

## Usage

Skills are loaded by agents at runtime via the `skill` tool or referenced directly in agent definitions. They provide the domain knowledge needed for agents to work effectively with specific technologies.

```bash
# Clone into any SwarmAgents workspace
git clone https://github.com/PoliedroSoftware/swarm-agents-skills.git skills

# Or add as submodule
git submodule add https://github.com/PoliedroSoftware/swarm-agents-skills.git skills
```

## Available skill packs

| Skill | Stack | Frameworks | Description |
|-------|-------|------------|-------------|
| [dotnet](./dotnet/SKILL.md) | .NET 8+ | ASP.NET Core, EF Core, MediatR | Clean Architecture, CQRS, testing, Docker |
| [angular](./angular/SKILL.md) | Angular 19+ | Tailwind CSS, TypeScript, RxJS | Standalone components, signals, reactive forms, Playwright |
| [java-springboot](./java-springboot/) | Java 21+ | Spring Boot 3, JPA, JUnit | Coming soon |
| [react](./react/) | React 19+ | Next.js, Tailwind, Vitest | Coming soon |

## Skill pack structure

Each skill pack is a `SKILL.md` file with YAML frontmatter:

```yaml
---
name: skill-name
description: What this skill covers
stack: technology-name
frameworks: [framework1, framework2]
version: 1.0.0
---
```

## How agents use skills

1. The orchestrator or planner agent loads the relevant skill via `skill` tool.
2. The skill's patterns and conventions become part of the agent's context.
3. The agent applies the patterns when writing code, reviewing, or testing.

## Contributing a new skill pack

1. Create a directory: `skills/{stack-name}/`
2. Add `SKILL.md` with frontmatter and comprehensive patterns.
3. Cover: architecture, component patterns, testing, deployment, common CLI commands.
4. Add a `.gitkeep` to empty directories (future stacks).
