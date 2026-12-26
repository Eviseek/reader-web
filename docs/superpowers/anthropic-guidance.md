# How plans in this repo follow Anthropic's guidance

Every plan in `docs/superpowers/plans/` follows these rules. A plan names this file instead of repeating them. A plan adds a line of its own only where it does something differently.

**Source:** `code.claude.com/docs/en/best-practices` and `code.claude.com/docs/en/common-workflows`, checked on 2026-12-21, previously 2026-12-18 (neither page shows a last-updated date). When you re-check them, update that date and any rule that changed.

## Rules

- **Give Claude a check to run.** Every task ends with a check that passes or fails: a Vitest test, a Playwright test, and for visual work a screenshot. A person looks at that screenshot, next to the reference if there is one. The docs name "a browser screenshot next to the mockup" as a check. They also say the most useful line in `CLAUDE.md` is the command that runs the check (ours: `pnpm typecheck && pnpm lint && pnpm test`). The docs list stricter ways to enforce it: a prompt instruction (what we do now), `/goal`, a `Stop` hook that runs the check, and `/code-review`.
- **Ask for evidence.** A task is done only when its report includes the command, its output and the screenshot path. "Should work" doesn't count. Before calling anything done, run the full `pnpm typecheck && pnpm lint && pnpm test` (see `CLAUDE.md`).
- **Plan, then build in a fresh session.** The guidance is to write the spec and plan down, then "start a fresh session to build from it". If you execute natively, run `/clear` between tasks (the docs say "between unrelated tasks"; we clear between every plan task, since each one is a separate PR). After two failed corrections on the same problem, `/clear` and write a better prompt instead of a third.
- **Small, testable increments.** One task per branch and per PR. Each task runs the full check suite on its own.
- **Independent review.** A fresh reviewer (a subagent or `/code-review`) checks each diff against the plan's spec. It should "report gaps that affect correctness and skip style" (the docs: "Don't drop the `skip style` part"). A reviewer subagent can be limited to read-only tools (`Read, Grep, Glob`), which Claude Code enforces.
- **A clear scope.** A plan covers exactly the items it lists. New feedback or new items get their own plan, so a plan doesn't drift while it's being built. *This is our own rule; the docs don't cover it.* The docs do ask for ambitious tasks ("empty and error states, the save flow wired up, keyboard navigation, not just the layout"). That fits here: those states belong inside a task, written into its plan, not added on the side.
- **Find the cause before fixing.** For a bug, collect evidence first (a failing test, a measurement, a log of the real values). Don't change behaviour based on a guessed cause. The docs' recipe: "write a failing test that reproduces it, then fix it".
