# VN character viewer

Names mentioned in dialogue or actions become bold, underlined buttons. Clicking opens a compact, accessible viewer without advancing the passage or losing log filters. The viewer browses the character's configured expression sprites, shows current public character and relationship stats, and requests a bullet summary on click using the player's selected model.

The summary sees only active-branch assistant story text through the clicked passage. Hidden profiles, inactive swipes, later passages, prompts, reasoning, memory, private variable rules and raw metadata are excluded. Stats use configured display fields and active, noninternal variable IDs; player-only values are excluded. Missing stats are shown as unavailable, never invented.

1. Add focused rendered regressions for mention matching, cutoff/privacy, single on-demand generation, late responses, sprites/stats, log preservation and keyboard focus.
2. Fetch current public variable values on click using authoritative session state and the engine activation evaluator; no values or rules are added to generation context.
3. Add the viewer module and connect main passage and dialogue log; block paging while open and preserve focus.
4. Run focused tests, compile/build, review privacy and interaction behavior.
5. Apply targeted root-file changes to the saved Magic Academy world, preserving authored assets and other files, and verify served desktop/mobile/short-landscape behavior.
