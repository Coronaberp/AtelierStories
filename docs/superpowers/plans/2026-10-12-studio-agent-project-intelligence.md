# Studio Agent Project Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add world audits, evidence-bearing dependencies, play/export preflight, persistent acceptance criteria, safe bulk planning guidance, and direct rollback to the Studio agent.

**Architecture:** Add pure, server-side world inspection and acceptance evaluators; expose them through the existing agent tool loop and persist run criteria in `agent_runs.context`. Reuse existing image viewing, approval, image-batch, and snapshot restore flows, and call a shared preflight endpoint from Studio playtest/export UI.

**Tech Stack:** Existing AtelierStories TypeScript monorepo, `@yumina/engine`, Hono, Drizzle, React, and existing Studio UI primitives. No dependency or schema-table change.

**Spec:** `docs/superpowers/specs/2026-10-12-studio-agent-project-intelligence-design.md`

## Global Constraints

- Work against the current uncommitted checkout and preserve all existing edits.
- Keep structural findings deterministic and attach evidence to dependency edges.
- Never claim a visual comparison unless the agent inspected the referenced image.
- Keep image generation and large write changes behind the existing confirmation/approval flow.
- Keep acceptance criteria on the agent run so resume and recovery retain them.
- Do not add or run tests in this task; run focused TypeScript typechecks/builds only.

## Review Focus

- Custom/non-literal VN asset files must produce an explicit incomplete-analysis result rather than a guessed repair.
- External URLs must not be treated as missing owned `@asset:` references.
- Opening-specific backgrounds must be checked with Global fallback behavior preserved.
- Disabled routes/endings must not be reported as executable coverage.
- Published-world rollback must continue through the existing pending-review gate.

---

### Task 1: Deterministic project intelligence

**Files:** Create `packages/server/src/lib/studio-tools/project-intelligence.ts`; reuse `packages/engine/src/world/vn-assets.ts` and the existing validator.

**Produces:** `inspectStudioWorld(world, options)` returns completeness, consistency inputs, a dependency graph, and preflight findings. Every graph edge has a source, target, relation, provenance, and evidence.

- [x] Implement VN period coverage, character coverage, route-ending coverage, reference extraction, variable-ID checks, and graph construction without evaluating authored code.
- [x] Represent parser limitations and missing IDs in the returned report.
- [x] Typecheck production `@yumina/server` source; the package command remains blocked by an unrelated test-file type error.

### Task 2: Agent inspection tools and bulk planning behavior

**Files:** Modify `packages/server/src/lib/studio-tools/tools.ts`, `packages/server/src/routes/agent.ts`, and `packages/server/src/lib/studio-tools/system-prompt.ts`.

**Consumes:** Task 1 `inspectStudioWorld` result.

**Produces:** Read tools for project completeness, consistency review inputs, dependencies, and preflight; the prompt guides the agent to inspect first, give an ordered bulk plan, use `view_image` for visual claims, and reuse existing approval flows.

- [x] Route each inspection tool to the current working world and return bounded, structured reports.
- [x] Ensure visual reports expose image references and require actual image inspection before mismatch claims.
- [x] Typecheck production `@yumina/server` source; the package command remains blocked by an unrelated test-file type error.

### Task 3: Persistent acceptance criteria

**Files:** Create `packages/server/src/lib/studio-tools/acceptance-criteria.ts`; modify `packages/server/src/routes/agent.ts`, `packages/server/src/lib/studio-tools/tools.ts`, and `packages/server/src/lib/studio-tools/system-prompt.ts`.

**Produces:** `set_acceptance_criteria` persists supported structured predicates to `agent_runs.context`; `check_acceptance_criteria` evaluates them against the current world; normal run completion is gated while any supported predicate is unmet.

- [x] Define bounded criterion shapes for scene periods, character coverage, required variable IDs, and preflight.
- [x] Persist, resume, and re-evaluate criteria after changes and before normal run completion.
- [x] On an unmet criterion, continue the run within its existing iteration limit or leave a truthful incomplete result; declining a required image batch now records the unmet criteria and waits for creator direction.
- [x] Typecheck production `@yumina/server` source; the package command remains blocked by an unrelated test-file type error.

### Task 4: Preflight before Studio playtest and export

**Files:** Modify `packages/server/src/routes/studio.ts`, `packages/app/src/features/studio/panels/playtest-panel.tsx`, and `packages/app/src/features/editor/export-card-menu.tsx`; create a small shared preflight client helper if needed.

**Produces:** An authenticated preflight endpoint for the current editable world; playtest/export surfaces blocking errors and warnings before proceeding.

- [x] Resolve the caller-owned working schema and verify each owned `@asset:` reference.
- [x] Block on definite errors; allow the user to continue past warnings.
- [x] Preserve save-before-play/export behavior and published-world review protections.
- [x] Typecheck production `@yumina/server` and `@yumina/app` source; the full server command still finds one unrelated test-file type error, while the full app command passes.

### Task 5: Direct Undo from agent activity

**Files:** Modify `packages/app/src/features/studio/components/agent-trace.tsx` and `packages/app/src/features/studio/panels/ai-chat-panel.tsx`; reuse `GET /api/studio/:worldId/snapshots?agentRunId=...` and `POST /api/studio/:worldId/rollback/:snapshotId`.

**Produces:** One Undo action on agent activity for runs with an applied snapshot; after restore, refresh the current editor world and show request failures inline.

- [x] Load the earliest snapshot only after the run persisted a real schema change, then restore it with the existing endpoint.
- [x] Prevent duplicate clicks while restoring and surface failures without hiding the activity.
- [x] Typecheck production `@yumina/app` source and run its full package typecheck successfully.

### Task 6: Integration pass

**Files:** The files above.

- [x] Run production-source TypeScript checks for server and app successfully.
- [x] Run `pnpm --filter @yumina/server typecheck`; it reports only the existing `src/routes/messages-state-isolation.test.ts` `Pool | PGlite.close` type error. Run `pnpm --filter @yumina/app typecheck` successfully.
- [x] Review implementation feedback and fix the image-decline acceptance gate and snapshot-only Undo edge cases; run `git diff --check` successfully.
