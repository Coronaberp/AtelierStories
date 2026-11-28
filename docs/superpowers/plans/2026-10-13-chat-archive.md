# Chat archive implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Tasks depend on the archive contract and are executed sequentially.

**Goal:** Wire the VN Export button in source and saved cards to a portable HTML transcript with JSON import and full-save restoration.

**Architecture:** A versioned shared JSON contract connects an authenticated archive API, a standalone offline HTML viewer, and the host app's export/import dialog. The sandbox opens the host dialog through its existing UI bridge. Saved VN roots and drafts receive a narrow, backed-up handler update.

**Tech Stack:** TypeScript, Zod, Hono, Drizzle, React, Node test runner, Playwright.

**Spec:** Approved chat design in this conversation, including the instruction to update source and cards.

## Global constraints

- Preserve the complete transcript and original order independently of viewer filters.
- Render recorded speaker identities and embed portraits for offline use.
- Import HTML by reading its JSON payload without running its scripts.
- Import into a fresh session with new IDs; do not modify the source save.
- Preserve unrelated dirty workspace changes and saved card content/configuration/locks.
- Keep existing app and VN visual conventions.

## Review focus

- Literal closing script tags, HTML and quoted data cannot execute as transcript content.
- More than one history page exports without truncation.
- Invalid archives and other users' sessions cannot produce writes.
- Repeated imports create independent sessions and remap checkpoint/memory references.
- Mobile touch and desktop can reach Export, download, filter, and import.

### Task 1: Archive contract and API

**Files:** `packages/shared/src/session-archive.ts`, `packages/server/src/routes/session-archives.ts`, corresponding tests and shared/server entrypoints.
**Interfaces:** `sessionArchiveSchema`, `SessionArchive`, `exportSessionArchive(userId, sessionId, mode)`, `importSessionArchive(userId, input)`.

- [x] Add and run failing schema and database round-trip tests.
- [x] Implement transcript/full-save serialization and authenticated fresh-session restoration, including state, persona, native memory and checkpoints.
- [x] Run the focused tests and record results.

### Task 2: Offline transcript and host flow

**Files:** archive viewer/client/dialog modules, chat view, library export modal, sandbox API/host handler and UI store.
**Interfaces:** `buildArchiveHtml(archive)`, `parseArchiveFile(content)`, `downloadSessionArchive(id, mode)`, sandbox `openSessionExport()`.

- [x] Add and run failing DOM tests for JSON extraction, filtering, sorting, and hostile content.
- [x] Implement offline avatars/media, named dialogue, responsive controls, transcript/full-save selection, and import preview.
- [x] Connect the chat and library actions to the shared flow.
- [x] Run focused tests and app build.

### Task 3: Source, saved cards and served verification

**Files:** `interfaces/vn/index.tsx`, narrow upgrade helper/test, `scripts/update-vn-export.mts`, QA artifacts.

- [x] Test the inert-handler upgrade, then wire the source Export action.
- [x] Discover owned cards, back up, compile and narrowly update active VN roots and saved drafts, retaining lock state.
- [x] Build/synchronize/restart the authorized local preview.
- [x] Verify persisted cards and real desktop/mobile export/import plus offline HTML controls.
- [x] Run required project checks and review the final change.

## Execution decisions

- Work in the existing feature checkout because it contains the running user-owned source changes; do not reset, stash, or commit unrelated work.
- The user explicitly instructed immediate implementation; proceed through the approved design without another approval gate.
- Full saves retain native memory structures; portable StoryHaven facts are retained as continuity notes when an embedding profile cannot be migrated across installations.
