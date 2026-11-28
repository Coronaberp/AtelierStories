# Persona control implementation plan

**Goal:** Add the approved three-position persona slider to VN Settings, defaulting to Player controlled, and update the requested account's example cards.

**Architecture:** Store the control mode on the story session outside rewindable game state. Pass it explicitly through the prompt and output filtering paths. Assisted mode drafts editable player text through the existing completion API and waits for Send choice.

**Spec:** The approved description in this chat, including the user's Settings screenshot and slider correction.

## Constraints

- Positions: Player controlled, Assisted, AI controlled; initial and legacy default: Player controlled.
- Explicit player input takes priority over personality. AI controlled personas can participate repeatedly, stopping before consequential new decisions.
- Player controlled and Assisted retain the current player-agency output filter.
- Settings persist per session; checkpoint restoration and navigation do not enable AI control in another session.
- Preserve existing assets, story content, UI customizations, and example-card editing locks.
- Update only verified target-account examples. The user confirmed the two shared local Magic Academy examples after account clarification.
- Work against the supplied source, preserving its existing uncommitted changes. Keep targeted source/card backups; do not commit unrelated work.

## Sequential tasks

### 1. Session policy and persistence

- [x] Add failing tests for opt-in output retention, default/manual filtering, prompt consistency, strict request validation, and session ownership.
- [x] Add shared mode normalization/instructions and a session column with idempotent startup DDL.
- [x] Add owned-session GET/PATCH endpoints and carry mode through send, retry/regeneration, continuation, and ending generation.
- [x] Run the focused policy/route tests.

### 2. VN Settings and Assisted flow

- [x] Expose session mode RPCs in the sandbox SDK.
- [x] Add a themed, keyboard/touch accessible three-position slider with current mode and explanatory text.
- [x] Add draft/review behavior for Assisted choices; preserve original input on failures and ignore stale draft completions.
- [x] Verify persistence, independent sessions, default behavior, and mode changes in desktop and mobile browsers.

### 3. Verification and requested example-card integration

- [x] Run required package tests, typechecks, and production builds; record failures and incomplete broad-suite checks.
- [x] Prepare a narrow, idempotent saved-VN-file patch with schema backups and optimistic concurrency.
- [x] Resolve the requested account before applying to its examples, including saved VN drafts.
- [x] Verify saved sources, compiled hashes, lock preservation, served build, and desktop/mobile interaction.

## Review focus

Late settings/draft responses after navigation; malformed mode requests; foreign sessions; switching back to Player controlled after AI output; saved custom VN source; active and inactive VN drafts; mobile slider taps and panel scrolling.

## Progress and rulings

Ruling: Implement in the current checkout with private targeted backups because the supplied feature depends on existing uncommitted VN and server changes. An unrelated clean worktree would omit those changes.

Ruling: Also reproduce the chosen-line presentation from filgachtic-coder’s card, as explicitly requested, without modifying that reference account.

Steering: Keep the chosen persona line and sprite visible after the reply completes. Only the player’s next forward click/keypress reveals the reply from its first passage.

Completed: Source and the two approved local examples are updated and served. Focused feature tests, engine suite, typechecks, production build, and desktop/mobile browser checks passed. Broad app/server suites retain failures outside this feature, and the server run was stopped after several workers stalled beyond their timeout. Live provider inference was not tested. See `docs/qa/persona-control/verification.md` for evidence and limits.
