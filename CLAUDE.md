# reader-web

Personal EPUB reader web app. pnpm monorepo: `apps/web` (Next.js, App Router, Tailwind, shadcn/ui) and `packages/shared` (`@reader/shared`, shared types).

## Commands (run from the repo root)
- `pnpm dev` - start Next.js dev server on port 3000
- `pnpm test` - Vitest in all packages (passes when there are no tests)
- `pnpm typecheck` - `tsc --noEmit` in all packages
- `pnpm lint` - ESLint
- `pnpm e2e` - Playwright (Chromium only); starts `next dev` itself

## Rules
- foliate-js is imported only inside `apps/web/src/lib/reader/foliate/`. Nothing else may import it.
- Never store EPUB positions as page numbers. Store a Locator plus absolute character offsets.
- The spec and plan live in `docs/superpowers/`. Read them before changing behavior.
- Ask the owner before commits unless already approved.
- The owner is a junior iOS dev: explain why in summaries, and compare alternatives.

## Conventions
- IDs: `crypto.randomUUID()`, generated on the client.
- Deletes are soft (`deletedAt` ISO string); list queries filter them out.
- Timestamps are ISO 8601 strings (`createdAt`, `updatedAt`).
- UI copy is in English.
- The `web` package name must stay `web` (`pnpm --filter web <script>`).
