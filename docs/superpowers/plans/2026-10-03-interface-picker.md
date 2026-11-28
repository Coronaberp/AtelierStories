# Interface picker and saved custom UI files implementation plan

**Goal:** Replace Component Name with a searchable VN / Classic / saved custom UI picker and a Save custom UI files naming modal.

**Architecture:** Keep runtime roots self-contained. Store reusable file snapshots in an authenticated account library; keep inactive edited interfaces in the card schema so switching back restores them. Only the root UI changes, preserving the story and installed bundles.

**Tech stack:** React, existing Radix Dialog, Zustand, Hono, Drizzle/PostgreSQL/PGlite, node:test, Chromium.

**Spec:** Latest user requests in this conversation.

## Constraints and review focus

- Label defaults VN — Visual Novel and Classic — Chat. Search by name and description.
- Save all current UI files, with a modal accepting long names and truncating to 50 Unicode characters on save, both client and server. Empty names cannot save.
- Keep unsaved source edits and bundle files across switching; save/reload retains the selected root.
- Scope library reads/writes to the authenticated account, keep source snapshots independent from the originating card, and exclude cached compiled output.
- Handle loading, missing presets, and failed saves visibly without replacing current files. Check IME, keyboard selection, Escape, and narrow mobile layout.

## Execution

- [x] Add failing root-switching and isolated route persistence tests.
- [x] Add typed root selection/archive fields and atomic account library routes with local bootstrap table.
- [x] Package the existing VN source as the default, with public bundled font/menu assets; add root-only switching action preserving bundle composition.
- [x] Add searchable picker and Save custom UI files modal beside it, with localized labels and errors.
- [x] Run focused tests, typechecks/build, restart the authorized local preview, and verify desktop/mobile selection, save/reload, truncation, and actual VN/Classic playback on a temporary card.

Root owns all edits in the dirty shared checkout. Existing agents perform read-only investigation and review.
