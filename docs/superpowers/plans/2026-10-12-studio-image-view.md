# Studio image reading implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement the dependent steps below in the existing checkout, preserving its unrelated changes.

**Goal:** Fix duplicate image paste and previews, let Studio inspect saved images, and support automatic cancellable background images plus image references queued during an active task.

**Architecture:** Reuse the existing clipboard helper and fullscreen viewer. Add a read-only `view_image` tool resolving owned `@asset` references through server storage, validating bounded image bytes, and delivering visual inputs to the selected vision-capable agent. Keep stored tool results compact and preserve the actual creator turn and image-generation reference selection.

**Tech Stack:** React, TypeScript, Sharp, Drizzle, existing LLM adapters and Codex bridge.

**Spec:** The creator's requests in this chat: each paste attaches once; clicking a thumbnail opens the full picture; the agent can open a saved sprite and inspect its appearance rather than infer from metadata.

## Global constraints

- Preserve shared Luna Max routing, endpoint profiles, separate Sol xhigh generation and the NSFW generation prohibition.
- Access only owned library/card images; never arbitrary filesystem paths or external URLs.
- Preserve unrelated uncommitted work and use scoped baselines. No commit requested.

## Review focus

- Clipboard FileList and item representations can have different timestamps.
- Both pending and persisted attachment thumbnails must open on touch and desktop.
- Foreign assets, non-image files and forged references must fail before storage reads.
- Reading an image must not silently select it for image generation or create a new creator turn.
- Text-only profiles must report inability to inspect rather than invent visual details.

### Task 1: Clipboard and preview

- [x] Reproduce duplicate native clipboard paste; add focused regression tests.
- [x] Prefer image FileList, falling back to clipboard items.
- [x] Reuse ImageLightbox for pending and sent attachments; release temporary object URLs.
- [x] Run app build, scoped lint, native desktop/mobile clipboard and preview checks.

### Task 2: Owned image inspection

Files: `packages/server/src/lib/studio-image-view.ts`, `packages/server/src/routes/agent-image-view.test.ts`, `packages/server/src/lib/studio-tools/tools.ts`, `packages/server/src/lib/studio-tools/system-prompt.ts`, `packages/server/src/routes/agent.ts`.

- [x] Write a route regression proving real image bytes reach the next provider iteration, ownership rejection and compact persistence; observe its failure.
- [x] Implement `readOwnedStudioImage(userId, ref, signal?)` returning validated visual bytes and metadata.
- [x] Implement provider-only delivery onto the existing creator request; preserve stored messages and tool-result ordering.
- [x] Add the read tool and instructions to inspect appearance before making visual claims; reject inspection with a known text-only profile.
- [x] Run focused route, reference, native bridge and policy tests; build server.
- [x] Activate safely and verify a real Codex image-reading request.

### Task 3: Background image jobs and cancellation

- [x] Persist configured image jobs with one request identity per tool call, independent worker cancellation, and no automatic regeneration on restart.
- [x] Start images automatically, let the main agent continue, and expose owned job reads and cancellation.
- [x] Restore lost image cards from durable status and keep completed assets visible if cancellation arrives after save.
- [x] Verify a native Luna task writes an independent lore entry while its Sol image job is still running, then saves the transparent PNG.
- [x] Verify mobile cancellation of a real running worker and the cancelled card after reload.
- [x] Remove the CSS checkerboard and verify generated full-image previews on desktop, portrait and landscape mobile.

### Task 4: Busy chat references and reconnect

- [x] Allow paste and image-only send while busy; upload references and persist them in idempotent steering messages.
- [x] Preserve newly pasted files during an earlier upload and preserve image references through acknowledgments and retries.
- [x] Verify native clipboard and the real upload/queue endpoint on desktop and mobile.
- [x] Bound saved-status reads, let Reconnect replace a hung read, and persist terminal server errors before emitting them.
- [x] Use graceful service child draining, without interrupting an active owner task.

### Task 5: Stale confirmation compatibility and final verification

- [x] Reproduce the screenshot's false confirmation error against a completed automatic job; actual Seira portrait job succeeded.
- [x] Replay the owned existing job before any approval transition, provider resolution or native lease; never restart or duplicate generation.
- [x] Match exact tool-call identity, reject ambiguous older cards, preserve the immutable prompt, and support cancelling old automatic cards.
- [x] Keep automatic `image_proposal` events nonterminal so later work and completion continue to arrive.
- [x] Decide missing-answer recovery before adding image cards; do not resurrect removed cards during ordinary refresh.
- [x] Pass 69 focused server tests, 20 app tests, app/server builds and scoped lint. Server typecheck retains one pre-existing unrelated test error; the earlier full app run has three unrelated failures.
- [x] Activate the latest changes only after the active owner run finishes; verify served build, stream completion, Reconnect and saved-answer recovery on desktop and mobile.
- [x] Remove temporary QA accounts, worlds, sessions and upload/generated objects; retain verification artifacts.

Verification artifacts are saved under `/var/home/staygold/jelavu/output/studio-paste-2026-10-12/`. Unrelated working tree changes are preserved; no commit was requested.
