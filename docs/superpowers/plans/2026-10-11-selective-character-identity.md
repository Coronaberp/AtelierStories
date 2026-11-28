# Selective character identity implementation plan

> **For agentic workers:** Use executing-plans for sequential shared-checkout edits and parallel-subagent-development for read-only review.

**Goal:** Retrieve only relevant biographies and prevent contradictory character identities from being saved.

**Architecture:** Hybrid name/alias, positive identity field, and semantic retrieval with compact identity priority. A shared pre-commit guard checks only introduced/discussed eligible characters, permits one identity correction, reparses it, then retains existing agency/state validation and provenance fences.

**Tech Stack:** Existing TypeScript, native PostgreSQL/pgvector, engine tokenizer, provider routing and usage ledger.

**Spec:** ../../qa/storyhaven-memory/character-retrieval-evaluation.md, Concrete implementation supported by these results. User approved implementation with “do it then”.

## Global constraints

- Keep biographies selective with 27 or 100+ characters; no whole-cast identity facts pinned to every request.
- Preserve author/runtime/hidden/condition/worldbook/lore-slot visibility and fresh-source provenance.
- Refit and route every extra request against its destination, preserving output and cancellation limits.
- Account for each review/correction separately; failed attempts preserve prior story and do not charge AtelierStories credits.
- Preserve existing player agency, state commands, structured formats, and continuation/regeneration baselines.
- Work on the existing dirty integration checkout; private baseline snapshots protect touched files. No broad staging or unrelated commits.

## Review focus

- Partial biographies and misleading negative role distractors at small budgets.
- Newly introduced characters, aliases and invented surnames in drafts.
- Legitimate apparent age and explicit accepted mutable identity changes.
- NSFW destination smaller than Story endpoint; failed/cancelled reviews and usage.
- World, state, swipe or history changing while review runs.

### Task 1: Selective identity retrieval

- [x] Add failing unit/native tests for compact identity parsing/packing and unnamed positive role matches in a large cast.
- [x] Implement pure identity packets and hybrid candidate supplement; retain semantic lookup and visibility.
- [x] Give needed identity packets priority over optional lore and biography details; exclude biographies in explicitly empty scenes.
- [x] Run focused retrieval/budget/provenance tests.

### Task 2: Shared character guard

- [x] Add failing tests for all three chat paths without optional state guard, existing-profile contradictions, surname errors, malformed evidence, one retry, correction failure and cancellation.
- [x] Implement strict reviewer with source-quoted evidence, selective packets, accepted changes separate from new draft, routed destination fitting and usage logs on every upstream attempt.
- [x] Integrate before effects in TurnOutputAttempt, reparse corrections and retain agency/state checks; fence commits independently of optional extension.
- [x] Run guard, routing, usage, transaction and existing focused regression suites.

### Task 3: Real endpoint validation and deployment

- [x] Run actual Qwen through the integrated guard and native retrieval using isolated QA fixtures; verify committed replies/reentry, usage and no wrong identity leaks.
- [x] Run typecheck/build, independent code review and service deployment/health checks.
- [x] Save public results with limitations and remove owned QA account/data/credentials after archival.
