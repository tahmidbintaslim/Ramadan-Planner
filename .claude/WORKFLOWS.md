# Workflows

## Standard Feature Flow

1. Update spec/docs if needed
2. Write a failing test (unit and/or E2E)
3. Implement minimal code changes
4. Run `npm run lint`, `npx tsc --noEmit` and `npm test`
5. Run `npm run translations:check`
6. Run `npm run build` and the affected Playwright specs
7. Take screenshots (phone and desktop, light and dark, bn and en) and look at them
8. Verify perf impact (bundle/caching)

## Output Format for Agent

- Summary
- Files changed
- Risks/edge cases
- Test checklist
