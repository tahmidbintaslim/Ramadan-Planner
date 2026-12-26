# .claude Directory

This folder contains agent-ready context and reusable workflows (skills).

- PROJECT_CONTEXT.md: product + constraints summary
- WORKFLOWS.md: how we build features in this repo
- SKILLS.md: skill index + when to use
- skills/\*: per-workflow SKILL.md files with frontmatter
- settings.json + hooks/: protects secrets, the lock file and merged migrations from edits, and checks the translations after
  a messages file changes. Tested by `npx vitest run .claude/hooks`
