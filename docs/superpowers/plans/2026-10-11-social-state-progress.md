# Current-state social progress plan

**Approved behavior:** Show one current relationship/reputation state. Actions increase or decrease its signed progress. At the current stage’s positive requirement promote one state, at its negative requirement demote one state; either change resets progress to 0. Each stage owns its requirement (Hatred100, Detested700, Acquaintance100, increasing requirements elsewhere). Five stages exist on each side of neutral; positive/negative endpoint requirements match. High positive states still require actual earned milestones. No day gates. Positive fill uses the field's chosen color; negative fill is black and displays the absolute magnitude.

**Scope:** Update the existing academy card and migrate its saved state labels/checkpoints without changing existing numeric counters or messages. Reuse its current visual design and owner API; restore the editing lock.

**Files:** author card source and checks in `output/social-current-state-2026-10-11/`; preserve unrelated card/workspace fields.

- [x] Back up the current card and saved sessions.
- [x] Observe failing checks for one-state progress, promotion/reset, action-driven demotion/reset, milestones, and no idle transitions.
- [x] Replace the previous overall-score state derivation with explicit state transitions and post-transition checkpoints. Keep state variables AI-read-only and restore malformed numeric writes.
- [x] Update prompts: mostly zero/small ordinary gains; consequential actions can earn larger progress. Any state can be reached on day 1. No automatic transitions merely because time passes.
- [x] Implement a single magnitude bar with the current stage’s own denominator: positive configured color, negative black with absolute progress only, no ladder axis/next-state text.
- [x] Validate schema, compile card and editor preview, test the production engine, and inspect desktop/mobile rendering with positive and negative examples.
- [x] Perform read-only review, save with optimistic concurrency, migrate labels/checkpoints, restore the lock, and verify the real chat.

**Review focus:** one transition per track per reply; no free progress from reset/checkpoint ordering; no access-alias bypass; demotion revokes invalid deeper milestones; preserving saved scores/history; negative fill and absolute display work without horizontal overflow.

**Verification:** 24 production-engine tests passed, including 220 track/stage/direction cases, per-stage requirements, equal positive/negative counts and endpoint requirements, resets, terminal clamping, earned milestones, malformed-input recovery, and no idle transitions. Card and editor status preview compile. Browser checks passed at 1440×1000, 390×844, 320×640, and 844×390; selected positive colors and black negative fill (25/100 Hatred and80/700 Detested) verified by computed styles and proportional widths. Real saved chat verified on desktop, portrait, and landscape; no browser errors or provider calls.

**Saved:** owner card844c4662-5847-4795-b630-a184bacd0ed9, compiled hash14eun5a:57c3, editing lock restored. All three saved sessions migrated only bookkeeping/legacy state labels; existing scores, turns, and message counts preserved. Actual provider judgement of action magnitude was not invoked. Backups and results are in output/social-current-state-2026-10-11.
