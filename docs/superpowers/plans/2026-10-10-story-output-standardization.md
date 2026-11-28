# Story Output Standardization Implementation Plan

> **For agentic workers:** Read-only investigation may run in parallel under parallel-subagent-development. The primary agent implements changes serially in the existing checkout and preserves its pre-existing work.

**Goal:** Audit every saved story and response variant, address every reproducible output problem found, and automatically convert recognized model formats into consistent story presentation.

**Architecture:** Keep the existing parser, state validator, player-agency filter, and VN interface. Add deterministic normalization at their existing boundaries, share format helpers where practical, and upgrade recognizable saved VN helpers in memory. Keep raw responses and original saved stories as evidence; normalization must never invent speech, decisions, identity, or game-state changes.

**Tech Stack:** TypeScript, Node, pnpm, Vitest, node:test, React, PostgreSQL, Playwright.

**Spec:** User requests in this chat: read all saved stories, fix unusual model behavior, standardize all formats, and tackle all problems found.

## Global Constraints

- Audit all stored chats, user inputs, assistant replies, inactive swipes, raw responses, choices, and persisted errors. Distinguish real stories, QA fixtures, and authored greeting placeholders.
- Preserve story meaning, authoritative state, literal player token, exact defined NPC names, and original raw responses.
- Normalize syntax only when its interpretation is supported by structure or established story context. Do not guess an ambiguous speaker or fabricate a choice or fact.
- Cover new sends, regeneration, continuation, manual choice generation, and rendering of existing saved replies.
- Avoid bulk rewriting historical rows or unrelated authored files. Keep all changes uncommitted unless explicitly requested otherwise.
- Verify using real saved examples, focused regression tests, the full engine suite, builds, served health, and mobile/desktop rendering.

## Review Focus

- Bracket tags, JSON, XML, markdown fences, quoted examples, links, and literal code must not be confused with state writes or speaker controls.
- Speaker aliases, NPC metadata, unsupported emotions, repeated/missing tags, and mixed actions/dialogue must not lose text or attribute it to the wrong person.
- Apostrophes, curly quotes, incomplete emphasis, escaped JSON, multilingual dialogue, and malformed choices must remain readable and submit the intended player input.
- Player aliases and hallucinated introductions must not replace {{user}} or authorize the model to enact a player's choice.
- Streaming prefixes, completed replies, saved cards, and old response variants must converge on the same completed presentation without corrupting state validation.

## Task 1: Complete the evidence audit

- [x] Export a read-only snapshot of all chats and messages to `.yumina-data/qa/story-format-audit-2026-10-10/all-saved-stories.json`.
- [x] Read all unique story texts and choices, retaining source message IDs and swipe indices.
- [x] Inspect server parser/validation and VN rendering in parallel without edits.
- [x] Record issue classes, representative real examples, affected paths, and proposed safe corrections in the audit report.

## Task 2: Normalize model output and choices

**Files:** Existing `packages/engine/src/parser/`, `packages/engine/src/prompts/speaker-tag.ts`, server choice-generation and turn-validation helpers; add focused helpers/tests only where the audit requires them.

- [x] Write and run failing regressions for observed parser/choice failures and adjacent format variants.
- [x] Implement shared, deterministic normalization without changing state authority or original raw drafts.
- [x] Check player identity and persona context in every generation path; fix prompt omissions identified by the audit.
- [x] Run focused server tests and the complete engine suite.

## Task 3: Normalize existing VN presentation

**Files:** `interfaces/vn/` helpers, generated persona templates, `packages/engine/src/world/persona-runtime-upgrade.ts`, and focused app tests as required by the audit.

- [x] Add real saved examples as renderer regressions before implementation.
- [x] Normalize recognized legacy speaker/action/dialogue/choice formats and upgrade shipped saved helpers in memory.
- [x] Verify that NPC identity and expression continuity survive mixed and unmarked passages.
- [x] Verify preservation of prose, quoted examples, literal controls, and player submission text.

## Task 4: Validate and apply

- [x] Run the final relevant suites, inspect the task-specific diff, and review all audit findings against implemented behavior.
- [x] Build engine/server/app and sync/restart the existing AtelierStories preview after checking for active generation.
- [x] Validate desktop and mobile rendering with real saved story fixtures and read-only browser interaction.
- [x] Re-run the corpus audit against the final parser and report resolved classes and any remaining semantic uncertainty explicitly.

## Evidence and execution notes

- Initial snapshot: 21 saved chats, 177 messages, 98 assistant rows, and 132 swipes. Live activity may add rows during the audit.
- Existing work in the checkout includes recent parser, player-agency, VN, and choice-generation edits. Preserve it and attribute only this task's new changes.
- Previous choice-token fix and corrected saved “Kael” choice are part of the baseline.

## Completion evidence

Applied to the running preview on 2026-10-11. See `.yumina-data/qa/story-format-audit-2026-10-10/completion-report.md` and the coverage matrix for validation, all 31 issue classes, and limits. Semantic truth cannot be supplied by format normalization; missing choices retain explicit manual recovery. Broader routing checks expose three unchanged policy/test mismatches, and a concurrent-write fixture stalled. These are recorded rather than counted as passing.
