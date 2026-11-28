# Illumi production workflow implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Illumi resolve references and targets automatically, track a complete image task lifecycle, integrate and verify safe outputs, and summarize outcomes with a structured clarification UI.

**Architecture:** Reuse `agentRuns` as the task identity and `generation_jobs` as the durable source of truth for each image. Add deterministic context resolution and safe batch integration around the existing managed VN maps and world snapshot/working-copy path. Derive compact activity summaries from persisted child jobs; extend the existing Studio question path instead of adding a second agent loop.

**Tech Stack:** TypeScript, Drizzle ORM, existing Studio agent/job services, React, Zustand, `@yumina/engine` VN asset readers/writers.

**Spec:** `docs/superpowers/specs/2026-10-12-illumi-production-workflow-design.md`

## Global Constraints

- Keep the current Studio split-pane and existing detailed activity traces.
- Keep owned-image reference validation and the existing NSFW image-generation policy.
- Auto-assign only exact targets in managed literal maps when the slot remains empty.
- Preserve successful image files if another job fails or target integration is unsafe.
- Keep automatic retry to two retries for known pre-submit capacity/rate-limit errors only.
- Limit scheduled work to three active image jobs globally and two per creator.
- Use the existing world snapshot/rollback and published working-copy save path.
- Keep the current shared checkout's unrelated changes; do not commit.

## Review Focus

- A requested target is ambiguous or uses an unsupported custom map; save the file and report it unassigned without modifying custom code.
- A target becomes occupied while generation is running; preserve that newer assignment and report a conflict.
- A job gets `STORAGE_LIMIT`, invalid-reference, unsafe-request, or expired/non-idempotent errors; preserve siblings and never present it as running.
- User-uploaded, manually selected, and project-selected references exceed five after deduplication; reject only the invalid image request with a clear message.
- The creator removes a reference while queued or answers a question after reconnect; persist/continue the exact resulting request and do not resurrect the removed reference or duplicate the task.

---

### Task 1: Resolve project assets and typed image context

**Files:**
- Modify: `packages/server/src/lib/studio-image-references.ts`
- Modify: `packages/server/src/lib/studio-tools/image-proposal.ts`
- Modify: `packages/server/src/lib/studio-tools/tools.ts`
- Modify: `packages/server/src/lib/studio-tools/system-prompt.ts`
- Modify: `packages/server/src/routes/agent.ts`

**Interfaces:**
- Add `StudioImageReference.role?: "identity" | "environment" | "style" | "creator"` and `automatic?: boolean`.
- Add `StudioImageTarget` with exact optional fields for kind (`background`, `sprite`, `portrait`, `cg`, `library`), `sceneId`, `period`, `openingId`, `characterId`, and `expression`.
- Add `resolveAutomaticStudioImageContext(userId, worldId, world, intentText, inputTarget?)`, returning typed references, project style instructions, a validated target, and unassigned reason when ambiguous.
- Preserve exact owned-reference checks for manual `referenceAssetRefs`; combine them with uploads and automatic refs under the existing five-reference cap.

- [x] Add deterministic matching over literal `scenes.ts`, `sprites.ts`, and character/style entries. Prefer portraits for identity, then `normal`/first sprite; match named scenes and same-scene period fallbacks; prefer explicit style entry image/text, otherwise one stable project background sample.
- [x] Validate every candidate reference through the current world/library ownership path and omit unavailable references without inventing image metadata.
- [x] Add optional exact target fields to `generate_image`; resolve target IDs against current world entries/maps and derive missing hints from the user's latest non-harness message plus image purpose.
- [x] In both single and parallel image generation, merge automatic project refs with uploads and explicit refs, and pass role guidance into the proposal so the image provider receives labeled references.
- [x] Update tool instructions so Illumi relies on automatic project resolution by default and uses list tools only when it needs to inspect visuals or resolve ambiguity.

### Task 2: Persist the task workflow and bound recovery

**Files:**
- Modify: `packages/server/src/lib/configured-image-jobs.ts`
- Modify: `packages/server/src/routes/agent.ts`
- Modify: `packages/server/src/lib/studio-tools/image-proposal.ts`
- Modify: `packages/app/src/features/studio/lib/types.ts`

**Interfaces:**
- Each image job persists `runId` as `taskId`, target context, typed references, `styleInstructions`, `assetStatus`, and bounded retry count inside the existing job parameters.
- `configuredImageJobs.list()` returns the durable child state plus a derived task summary with total, queued, running, failed, completed, assigned, and verified counts.
- `configuredImageJobs.removeReference(userId, worldId, jobId, key)` only updates a still-queued job during its short automatic preparation window.
- Keep `generation_jobs.status` authoritative for each child image; distinguish generated, assigned, unassigned, failed, and cancelled asset outcomes.

- [x] Add an eight-second automatic preparation window to queued reference-based jobs, then allow the manager to start them normally without a confirmation click.
- [x] Add an owner-checked endpoint and manager method for removing one typed reference while its job remains queued; make the response update the saved proposal and generator input atomically.
- [x] Cap the scheduler at three globally active jobs and two active jobs per creator while preserving the one-at-a-time local GPU-provider rule.
- [x] Retry only `GENERATION_BUSY` and `RATE_LIMITED` errors up to two times with a persisted attempt count and bounded `notBefore`; all permanent/unsafe/storage/ambiguous failures become terminal.
- [x] Preserve real `errorCode` and terminal status in card data and task summaries; do not map failed rows to `generating`.
- [x] Group jobs by task/run and derive current phase/counts without storing duplicate aggregate status.

### Task 3: Integrate exact results in one reversible batch

**Files:**
- Create: `packages/server/src/lib/studio-image-workflow.ts`
- Modify: `packages/server/src/lib/configured-image-jobs.ts`
- Modify: `packages/server/src/lib/studio-tools/vn-asset-tools.ts`
- Modify: `packages/server/src/lib/studio-tools/tools.ts`
- Modify: `packages/server/src/lib/studio-tools/tool-executor.ts`
- Modify: `packages/server/src/routes/agent.ts`
- Modify: `packages/server/src/lib/pending-edit.ts` only if required to share the existing transaction

**Interfaces:**
- Add a validated `operations` batch form to `edit_vn_assets` while retaining its single-operation shape.
- Add `integrateCompletedStudioImageTask(userId, worldId, taskId)`, which reads the latest working schema, applies eligible exact targets, creates one pre-change snapshot, saves through `writeStudioWorldSchema`, re-reads, and marks only verified assignments.
- The task integration result reports `assigned`, `unassigned`, `conflict`, and `failed` outcomes per saved image.

- [x] Apply a bounded batch of `edit_vn_assets` operations sequentially against the latest working world, preserving existing one-operation calls and per-operation errors.
- [x] When all jobs for a terminal agent run have settled, integrate successful exact background-period, sprite-expression, and portrait targets in one batch.
- [x] Skip targets that are already occupied or unreadable; retain their generated images in the library and record the specific unassigned reason.
- [x] Create one world snapshot before the task batch, preserve the published-world working-copy gate, and verify each map/portrait assignment points to the saved asset before marking it assigned.
- [x] Run structural preflight on the resulting working world and attach its outcome to the task summary.
- [x] In agent instructions, use one validated `edit_vn_assets` operations batch for any remaining manual asset assignments and verify coverage before reporting task completion.

### Task 4: Show compact outcomes, editable references, and answer cards

**Files:**
- Modify: `packages/app/src/features/studio/lib/types.ts`
- Modify: `packages/app/src/features/studio/components/image-proposal-card.tsx`
- Modify: `packages/app/src/features/studio/components/agent-trace.tsx`
- Modify: `packages/app/src/features/studio/panels/ai-chat-panel.tsx`
- Modify: `packages/app/src/stores/studio.ts`
- Modify: `packages/server/src/lib/studio-tools/tools.ts`
- Modify: `packages/server/src/routes/agent.ts`
- Modify: `packages/app/src/locales/en/editor.json` if existing locale keys are needed

**Interfaces:**
- Add `questionPrompt` to committed-turn/chat-message data with `question`, optional `rationale`, and up to four `{ label, description? }` options.
- Add a compact run-level task summary model derived from image jobs and a per-image detail view.
- Render reference chips with role labels and a remove action that calls the queued-job endpoint; disable removal after execution starts.
- Render an `ask_user` answer card with selectable options and a free-text answer; submit the selected answer through the existing chat send path and resume the same conversation.

- [x] Group multiple image cards from the same agent run under a single headline summary while leaving each original trace available under expandable details.
- [x] Display generated/assigned/verified/failed counts and accurate terminal errors from server data; show assigned only after server verification.
- [x] Show small identity/environment/style/creator chips and remove buttons only during the preparation window.
- [x] Extend `ask_user` with optional structured choices, store the question on the committed turn, and include it in live and recovered client events.
- [x] Add the compact answer card with keyboard-accessible choices and a free-text path; selecting either sends a normal user answer and continues the prior conversation.
- [x] Ensure an answer already following a question disables the old card after reload.

### Task 5: Verify the integrated workflow

**Files:**
- Review changed files and run package-level static checks only.

- [x] Run focused server and app typechecks for the changed production sources. Both pass with server test files excluded; the full server typecheck still reports the pre-existing `messages-state-isolation.test.ts` union error.
- [x] Run the local app and server builds if the existing checkout supports them.
- [ ] Inspect the served asset-reference/job/question paths for status and ownership consistency; do not issue a live/billable image-provider request.
- [x] Review `git diff --check` and the targeted diff; leave unrelated working-tree changes untouched and do not commit.
