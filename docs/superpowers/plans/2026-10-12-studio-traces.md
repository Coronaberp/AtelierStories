# Studio activity traces implementation plan

> **For agentic workers:** Use superpowers:executing-plans in the existing checkout. Preserve unrelated changes; independent review may be delegated read-only.

**Goal:** Show expandable, factual agent activity in Studio and fan out image jobs into independent, concurrent Codex sessions.

**Architecture:** Format bounded, allowlisted trace fields from existing tool calls and actual results. Stream them without ending the main task and recover completed traces from the owned saved tool transcript. Store a single trace group per run in the conversation; use the existing image viewer for inspected images.

**Tech Stack:** Shared TypeScript helpers, existing Hono SSE/status, Zustand, React, Lucide and ImageLightbox.

**Spec:** The creator's supplied trace screenshot in this chat, following the Codex task that inspected backgrounds while the UI displayed only Thinking.

## Global constraints

- Preserve automatic background images, Cancel, busy reference queues, owned image inspection and NSFW generation prohibition.
- Show tool activity and outcomes only; do not expose private reasoning, credentials, full tool payloads or image data URIs.
- A requested action is not a completed action. Recover only from actual stored results and preserve deleted history.
- Do not restart the service during owner agent/image work.

## Review focus

- Failed read or save must not appear as successful work.
- Replay, reconnect and reload must update one trace group without duplicate rows or answers.
- Trace-only messages must not suppress missing-answer recovery or enter model conversation history.
- Long search text/file names must wrap on mobile; images must open by touch and desktop.

### Task 1: Compact trace formatting

- [x] Observe failing tests for read/search/image/write formatting, allowlisted details, failure outcomes, and stored-result recovery.
- [x] Implement shared formatter/recovery with bounded fields and no arbitrary payload serialization.
- [x] Build shared library and pass focused tests.

### Task 2: Streaming and recovery

- [x] Add read/write/queued-image trace events after actual execution.
- [x] Recover trace snapshots from owned run status without extra provider calls.
- [x] Merge live requests and results into one stable trace group, persist it in chat, and keep trace-only messages out of model input/rescue eligibility.
- [x] Add collapsible activity rows and full-size image previews using the existing design.
- [x] Pass focused trace/recovery tests, builds and scoped lint.

### Task 3: Served QA

- [x] Safely activate and verify desktop/mobile read, search, image, failed write and completed write rows, collapse/expand, image preview and reload.
- [x] Verify actual owned Codex task trace recovery; preserve ongoing owner tasks.
- [x] Remove temporary QA account/worlds/objects and retain artifacts.

### Task 4: Parallel image generation (creator clarification)

- [x] Observe worker and native-service serialization failures before changing admission.
- [x] Queue multiple configured image calls in one main-agent step, without confirmation.
- [x] Run up to four independent native image sessions, keep additional jobs queued, and cancel each independently.
- [x] Retry only pre-submission busy/rate admission, preserving the durable request identity and cancellation state.
- [x] Queue raster validation/save work with two active decoders so four simultaneous completions are retained without provider replay; test cancellation while waiting.
- [x] Show queued versus drawing status on image cards.
- [x] Verify a real two-image overlap while Luna completes the main turn; both native Sol/xhigh images save separately. Earlier native background QA separately proves a lore save while an image draws.
- [x] Preserve NSFW rejection for requests and reference images, owned image access and no automatic provider replay.

Evidence is saved under `/var/home/staygold/jelavu/output/studio-paste-2026-10-12/`: focused tests, browser trace and parallel-card checks, native parallel intervals, saved provenance, activation and cleanup reports. The broad server typecheck includes unrelated failures in concurrent quota-removal work and the existing message-state test; it is not claimed as passing.
