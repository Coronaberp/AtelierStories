# Academy social states implementation plan

> **For agentic workers:** Implement this card update in this session. Preserve unrelated workspace work. A read-only final review may run independently.

**Goal:** Update the existing academy card with earned positive/negative relationship and reputation states, slower progression, and matching VN visualization.

**Architecture:** Keep existing numeric scores. Add engine-derived, AI-read-only state variables, writable milestone flags, and an evidence ledger. Use authored card reactions for score limits and state resolution; change only the card's social rules and status layout. Save through the owner API with optimistic concurrency and restore its editing lock.

**Tech stack:** Existing AtelierStories world schema, reaction engine, TSX card bundler, Playwright.

**Spec:** The approved design in this chat: negative/neutral/positive states, meaningful transitions, slower gains, plus visualization on the existing card.

## Global constraints

- Relationships remain -100..100, neutral 0. Reputation remains 0..100, ordinary 50.
- Preserve existing session scores, history, assets, other status fields, and unrelated rules.
- Relationship states: Hated, Hostile, Distrustful, Wary, Neutral, Familiar, Friendly, Trusted, Close, Bonded.
- Reputation states: Disgraced, Shunned, Disreputable, Disliked, Ordinary, Noticed, Recognised, Respected, Renowned, Legendary.
- Advanced positive states require milestones; closeness does not imply romance.
- Use the existing parchment/charcoal/gold theme, current fonts, and character colors. Negative standing uses muted crimson, positive standing uses the existing accent, with a neutral center and textual labels.

## Review focus

- Existing high scores must not automatically grant deep bonds or legendary standing.
- Fresh-game large or repeated AI operations must be capped on the final score.
- Existing games initialize limit bookkeeping without resetting scores.
- State writes cannot bypass AI-read-only access; missing or inconsistent milestones fail closed.
- Mobile touch navigation, keyboard tabs, negative standing, neutral standing, and screen-reader meter labels must work.

## Task 1: Update and apply the academy card

**Files:** author and verify artifacts in `output/social-states-2026-10-11/`; save only the requested card through the API.

- [x] Save the authoritative API card and current session evidence as backups.
- [x] Write behavioral tests using the real reaction engine; observe failure on the current card.
- [x] Add state derivation, milestones, slower character-specific rules, and per-reply score limits (+8/-12 affinity; +5/-10 reputation). Ordinary gains remain 0..2 in the narrative rules. New games cap the first reply; existing games establish their limits on their first post-update reply.
- [x] Add earned-state milestones with no day gates. User steering: every state must be achievable on day one when genuinely earned through difficult/consequential actions. Time passing is never a substitute for evidence.
- [x] Replace the card's instant-love instruction and large-gain directive examples.
- [x] Add a centered standing meter, current state, preserved numeric score, and next-state requirement to the existing VN status layout. Keep source and compiled bundle consistent.
- [x] Run progression tests, schema validation, and card compilation.
- [x] Test actual rendered desktop and portrait/landscape mobile status paths, including negative/neutral fixtures and touch scrolling.
- [x] Perform a read-only final review, apply with `baseUpdatedAt`, restore the lock, and verify saved source plus the active chat.

## Execution notes

- User explicitly requested implementation and a card update; proceed without another approval round.
- This is a card-only change. No service restart, provider calls, core engine changes, or score reset.
- Ruling: remove the proposed day floors after the user's correction. Difficulty comes from meaningful action and earned recognition, not elapsed time.

## Verification record

- All 12 behavioral checks pass against both source and the installed engine build.
- Independent review found alias, malformed-score, and malformed-milestone bypasses; all were reproduced in failing tests and corrected within the card.
- QA passed desktop 1440x1000, portrait 390x844 and 320x640, and landscape 844x390. Real touch scrolling, keyboard tabs, negative/neutral/earned fixtures, and meter accessibility labels were checked.
- The card was saved through the owner API with optimistic concurrency; its editing lock was restored.
- Three existing owned sessions received derived states and initial score-limit bookkeeping; original values, turn counts, and messages were preserved, with session backups.
- No provider generation was requested; future model judgement of narrative milestones has not been live tested.
