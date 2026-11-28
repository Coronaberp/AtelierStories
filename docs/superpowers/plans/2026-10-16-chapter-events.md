# Chapter events implementation plan

**Goal:** Author and run chapter-bound events with prerequisites, ordered scenes, required moments and lasting effects.

**Approved scope:** The user requested the previously described Events section. Implement the feature in the shared engine, Studio and agent tools; retain existing cards and playthrough data. Do not insert or rewrite Fated Clash on a real card without a separate request.

**Architecture:** Chapters contain stable event/scene/moment definitions. Engine-owned playthrough progress remains outside model-writable variables, survives snapshots and rewinds with regeneration. Only the current eligible event scene is prompted. A low-thinking review of the final narrative supplies quoted evidence for current required moments. Missing/invalid evidence or a failed review never advances progress. Scene and event effects apply once, after completion gates pass. Existing condition and variable-effect controls are reused.

## Sequential implementation

- [x] Engine schema and tests: chapter scoping, prerequisites, ordered completion, quoted evidence, one-time effects and toggles, no future-scene prompt leakage, validation and snapshot normalization.
- [x] Server integration and tests: review only active required moments; low thinking, bounded input, no self-reported model completion; apply progress on send/regenerate/continue; preserve isolation, branching and regeneration baselines.
- [x] Studio authoring: Events within the chapter editor, scene ordering, required moment text, prerequisite/completion conditions and variable/lore effects. Use existing compact styling and guard read-only mode.
- [x] Native agent authoring: extend write_chapter to preserve and author events, expose validation diagnostics and add instructions for event beats within a chapter.
- [x] Verify engine/server/app focused tests and builds, run mobile/desktop browser save/reload and editor interactions against temporary fixtures, activate only when idle, inspect screenshots and clean fixtures.

## Verification

Engine: 65 files, 1,388 tests passed. Server: 40 focused tests passed, including all generation paths, effect cascades, event review, native agent authoring, low-thinking routing and regeneration. Editor: 34 existing store/load/save/guest tests passed. Engine/server/app builds and focused editor lint passed.

The actual served Studio passed 1440×900 and 390×844 browser authoring, enablement, prerequisites, scene/moment editing, ordering/deletion, variable/lore effects, save/reload, stable IDs, native scrolling and overflow checks. Screenshots were inspected. Those same saved definitions passed offline progression, one-time effects, reload, regeneration and forged-progress rejection using a simulated reviewer. No live model/provider calls were made. Temporary QA cards were deleted.

Activation occurred only with zero active agents, image jobs and story generations; the service drained cleanly. Served entry scripts match the new app build and health is OK. Server typecheck retains three pre-existing test errors in messages-state-isolation.test.ts and session-chapters.test.ts; no new feature type errors were present. See `/var/home/staygold/jelavu/output/chapter-events-2026-10-16/` for logs and screenshots. No real card content was migrated and no commit was made.

## Review focus

No crossing chapters or skipping scenes; no replay after reload; missing evidence fails closed; authored IDs and effects validate; all turn paths and regeneration use the same progress contract; existing cards without events remain unchanged. Model review is fallible: it confirms quoted evidence, not a mathematical guarantee of narrative meaning. A failed review leaves the scene pending rather than rejecting a usable story reply.
