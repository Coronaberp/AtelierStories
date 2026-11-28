# Routes and Endings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans for native implementation. Read-only investigation and drafts outside the checkout can be delegated; final edits are serialized by the root agent.

**Goal:** Give every AtelierStories story creator separate Routes and Endings controls with deterministic session progression and authored or AI-written closing prose.

**Architecture:** First-class world entities feed a pure engine evaluator; session snapshots preserve its authoritative story state. Existing gameplay transactions select pending endings. An owner-scoped completion endpoint persists closing prose once, and the shared chat store and host surface handle completion across Classic, VN, and custom roots.

**Tech Stack:** Existing TypeScript, Zod, Hono, Drizzle/PGlite, React/Zustand, engine Vitest, server/app Node tests, and Playwright. No new product dependency.

**Spec:** `docs/superpowers/specs/2026-10-04-routes-and-endings-design.md`, approved by the user with "Ok start".

## Global Constraints

- Routes and Endings are independent of the selected interface, including non-VN stories.
- Story structure is enabled by default; disabling it selects Open-ended mode and preserves definitions.
- One active route per session; creator conditions determine transitions and optional route locking.
- Higher priority wins; equal priorities resolve by stable ID.
- Selected route and ending records capture their authored definitions.
- Authored ending presentation needs no provider call. AI ending prose uses the player's selected model, captured outcome, and existing authorization/accounting.
- Persist ending-ready before generating closing prose. Retry never reruns the player action or completed scene.
- Provider invocations are attempt-scoped; successful presentation persistence is operation-scoped and history-fenced.
- Preserve branch, checkpoint, rewind, and swipe provenance; unavailable historical state must not be fabricated.
- Preserve unrelated checkout changes and existing story data. Build the local edition; do not restart services.
- No Nexus points, automatic backgrounds, gallery sharing, or semantic-judge model call in this change.
- Native root execution with isolated draft/read-only delegation; do not commit unrelated or concurrent work.

## Review Focus

1. Pending closing output arrives after rewind/swipe/edit: stale completion cannot mutate history (Tasks 3 and 4).
2. A variable or route is deleted: invalid references cannot silently broaden an ending (Tasks 1 and 2).
3. Creator changes a selected definition or toggles Open-ended: recorded outcomes stay immutable (Tasks 1 and 3).
4. Closing provider fails after the scene is persisted: reload and Retry ending preserve exactly one player action (Tasks 3 and 4).
5. Older custom roots still send messages or cached whole-state patches: server blocks terminal continuation and protects story state (Tasks 3 and 4).

## Shared contracts

Create `packages/engine/src/types/story.ts` and export its types from the engine package:

- `StoryRoute`: `id`, `name`, `enabled`, `priority`, `guidance`, `conditions: Condition[]`, `conditionLogic: "all" | "any"`, `lockOnEntry`.
- `StoryEnding`: `id`, `name`, `enabled`, `priority`, `routeIds: string[]`, `conditions`, `conditionLogic`, `allowUnconditional`, `outcome`, `mode: "authored" | "ai"`, `prose`, `guidance`.
- `StoryProgress`: `status: "playing" | "ending-ready" | "completed"`, optional captured `route` (`id`, `name`, `guidance`, `enteredTurn`, `locked`), optional captured `ending` (`id`, `name`, `outcome`, `mode`, `prose`, `guidance`, `selectedTurn`, `operationId`), optional `presentation`.
- `WorldDefinition.routes?: StoryRoute[]`, `WorldDefinition.endings?: StoryEnding[]`, `WorldSettings.storyStructureEnabled?: boolean`, `GameState.story?: StoryProgress`.
- `resolveStoryProgress(world: WorldDefinition, state: GameState, options?: { selectEnding?: boolean; operationId?: string }): GameState` returns a cloned state with authoritative progress; selectEnding false is for initialization/load.
- `completeStoryEnding(state: GameState, presentation: string): GameState` requires a pending ending and preserves its captured outcome.
- `getStoryValidationIssues(world: WorldDefinition): Array<{ entityId: string; message: string }>` reports duplicate IDs, missing conditions/route references, and invalid enabled endings.
- `storyPromptBlock(world: WorldDefinition, state: GameState): string` exposes only active route guidance for ordinary play.
- Completion API: `POST /api/sessions/:id/ending` with `{ operationId, messageId, activeSwipeIndex, model? }`; response `{ data: { message, state, creditCost? } }`.
- App `completeEnding(): Promise<void>`, `isCompletingEnding: boolean`, `endingError: string | null`; SDK exposes read-only `storyProgress` and `retryEnding(): Promise<void>`.

### Task 1: Engine contracts, evaluator, validation, and snapshot support

**Files:** Create `types/story.ts`, `story/progression.ts`, `story/schema.ts`, `__tests__/story-progression.test.ts`; modify `types/index.ts`, `world/schema.ts`, `state/game-state-manager.ts`, `prompts/prompt-builder.ts`, `index.ts`, `validation/world-validator.ts`, `diff/world-diff.ts`, and relevant migration/merge code.

**Consumes:** Existing `Condition`, `checkConditions`, variable declarations, and snapshots.
**Produces:** All engine contracts above and backward-compatible Zod fields/defaults.

- [ ] Write failing tests for priority/ties, locks, all/any/valueRef, missing declared variables, invalid endings, Open-ended, captured records after source edits/deletion, pending idempotency, completion, and snapshot cloning.
- [ ] Run `pnpm --filter @yumina/engine exec vitest run src/__tests__/story-progression.test.ts` and confirm missing behavior.
- [x] Implement typed contracts and pure progression/schema modules. Empty routes/endings preserve existing worlds. Invalid definitions never qualify; unconditional endings require allowUnconditional.
- [x] Preserve story through GameStateManager normalization and deep snapshots. Inject only current route guidance into ordinary prompts.
- [x] Include entity changes and structural setting changes in save/review diffs and merge/import paths; disabled incomplete ending drafts remain editable.
- [x] Run new tests plus game-state-manager, prompt-builder, world-validator, world-diff, and world-migration tests; build/typecheck engine.

### Task 2: Creator controls and first-class persistence

**Files:** Create `features/editor/components/story-structure-panel.tsx`, `features/editor/sections/routes.tsx`, `features/editor/sections/endings.tsx`, focused editor tests; modify `stores/editor.ts`, `editor-shell.tsx`, `quick-create-editor.tsx`, locale editor JSON, Studio schema/tool definitions and validation/save guards.

**Consumes:** Engine world contracts and `getStoryValidationIssues`.
**Produces:** Shared Routes/Endings authoring in simple and advanced modes; validated world persistence and Studio editing.

- [ ] Write failing tests for default-on drafts, load/save collections, optimistic merge, disabled definitions, condition references, and Studio field acceptance.
- [ ] Run focused app/server authoring tests and confirm missing fields or controls.
- [x] Add the Story category and independent Routes/Endings sections for all interfaces; mount the same panels in simple mode's Story selector.
- [x] Implement CRUD, priority, active-route guidance, locking, shared structured/open-ended toggle, all/any conditions, ending route restrictions, authored/AI fields, and deliberate unconditional activation using current shared controls.
- [x] Preserve collections in explicit editor load/copy/save/merge paths. Report invalid references visibly, enforce guest/read-only modes, and register new collections in Studio authoring/save review paths.
- [x] Run focused tests, app typecheck, and lint touched UI components.

### Task 3: Authoritative turn progression and durable ending completion

**Files:** Create `packages/server/src/lib/story-ending.ts`, focused service/route tests; modify `routes/messages.ts`, `lib/game-state.ts`, `lib/regeneration-state.ts`, session history guards, model/provider usage endpoint registration if required.

**Consumes:** Engine contracts/evaluator and existing model resolution, session ownership, stream reservations, provider, usage, credits, and transactions.
**Produces:** Durable pending/completed story state and the ending API; terminal guards.

- [ ] Write failing tests for owned sessions, state-patch forgery, normal-send/continue/choice/active-regeneration guards, snapshot reconciliation, authored completion, AI validation/retry, idempotency, and stale history.
- [ ] Run server focused tests with isolated PGlite fixtures and mocked providers; confirm missing behavior.
- [x] Resolve routes before prompting; evaluate progression after validated effects and reactions on send, regenerate, and continue before the existing snapshot transaction.
- [x] Preserve authoritative story during ordinary state patches and reconcile it through latest vs historical regeneration. Add safe missing-snapshot guards to structured history restoration.
- [x] Implement ending completion endpoint using latest assistant/active swipe and operation ID. Authored mode appends saved prose without resolving a provider. AI mode buffers one closing-only call with captured outcome, route, and scene context; parse and reject choices/state directives/empty output.
- [x] Acquire session and user concurrency before provider work. Freeze the baseline, assign an attempt ID, account usage under existing policy, and compare-and-set message/swipe/session state in a transaction. Append closing prose once, clear choices, persist presentation and completed snapshot. Keep pending state on failure.
- [x] Block ordinary generation for pending/completed sessions before writes or provider work; permit valid rewind/checkpoint/branch operations.
- [ ] Test each failure/staleness class from Review Focus, then run related existing state-isolation, stream-registry, regeneration, revert, branch, and checkpoint tests; server typecheck.

### Task 4: Shared player runtime and presentation

**Files:** Create `features/chat/story-ending-status.tsx` and focused runtime tests; modify `stores/chat.ts`, `features/chat/chat-view.tsx`, `features/chat/world-renderer.tsx`, custom component runtime contract/renderer, sandbox SDK/API types, and `interfaces/vn/index.tsx` only where needed to suppress terminal choices.

**Consumes:** Completion API and session `GameState.story`.
**Produces:** Shared loading/error/completed ending presentation, automatic first completion attempt after a committed turn, explicit retry, and read-only SDK story status.

- [ ] Write failing tests for automatic completion once after onDone, no automatic paid retry on reload, pending/completed input guards, duplicate retry clicks, target operation/message/swipe, and stale session switches.
- [ ] Run focused tests and confirm missing ending behavior.
- [x] Implement store completion with a per-session operation guard, buffered request, updated active message/state, and visible error. Retain pending ending on reload and expose Retry ending.
- [x] Add a shared host status surface across Classic/VN/custom roots; forward storyProgress/retryEnding in SDK. Prevent ordinary send, continuation, and choices through shared store and built-in VN checks.
- [x] Preserve VN loading/no-partial-stream behavior, final-page navigation, per-button styling, and mobile bottom layout.
- [x] Run focused runtime tests and typecheck. Check SDK defaults for older/custom roots.

### Task 5: Browser QA, build, and review

**Files:** Add `scripts/check-routes-endings.cjs` and results/screenshots under `docs/qa/routes-endings/`.

**Consumes:** Integrated feature and local compiled artifacts.
**Produces:** Reviewable evidence and built local edition without service restart.

- [x] Compile the local edition with `VITE_EDITION=local pnpm build`.
- [x] Run a browser harness with API/provider mocks at 390px and 1440px. Verify simple/advanced sections, Classic/VN visibility, condition edits/save/reload, Open-ended toggling, authored ending, AI loading/error/retry, minimal custom root, and blocked terminal continuation.
- [x] Inspect screenshots and page errors/overflow; fix actual defects and rerun only affected cases.
- [x] Run focused regression tests, typechecks, and lint; record unrelated baseline failures distinctly.
- [x] Obtain read-only review of final integration, fix material issues, and record commands/results in the QA report.
- [x] Report source changes, built/tested scope, no restart, and any remaining limitations. Do not claim the running server loaded new backend code without a restart.

## Execution

The user asked to start implementing the approved design. Use native execution in this session. Root owns final shared-checkout edits; delegates may investigate and prepare isolated drafts or review without changing the shared tree. Do not request implementation authorization again for the already approved scope.


### Execution evidence (2026-10-04)

All five implementation tasks are complete in source. The local build and scoped validation passed; see [verification](../../qa/routes-endings/verification.md) and [roadmap](../../story-features-roadmap.md). No service restart or live deployment was performed.

Focused tests were added for the planned behaviors. The editor default test has recorded red/green evidence; not every delegated test has a preserved initial red run, so the initial failure-recording checklist lines remain unchecked rather than claiming evidence that was not retained. Representative failure/staleness cases passed (provider format failure/retry, ownership/operation/swipe, session-state CAS, stale/malformed client responses, and missing historical state), supplemented by existing concurrent state-isolation tests and read-only review. A separate runtime browser harness was added as `scripts/check-story-ending-runtime.cjs`.
