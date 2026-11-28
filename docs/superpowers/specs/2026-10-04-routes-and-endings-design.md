# Routes and Endings

## Intended outcome

Creators can give a generative story deterministic routes and ending outcomes. The journey remains flexible; AtelierStories owns which route is active and which ending is reached. An ending uses either exact creator-written prose or AI prose constrained to a creator-written outcome. This works in Classic chat, VN, and custom interfaces.

The creator gets separate **Routes** and **Endings** editor sections. Variables continue to hold stats and flags used by conditions. Story structure is enabled by default; disabling it selects **Open-ended** mode and disables route and ending enforcement.

## Scope and decisions to review

- Implement Routes and Endings first. Nexus points, automated background generation, and sharing generated media are outside this change.
- Initial assumption: one active route per session. Multiple relationships and statistics can still progress simultaneously. The creator can permit route switching or lock a route on entry.
- Routes and Endings are independent of the selected interface, including non-VN stories.
- New stories default to structured mode with empty route and ending lists. An empty definition does not force an ending or change ordinary play.
- Existing worlds without these fields retain their current behavior. Importing, copying, and exporting a world preserves the new definitions.
- Build and verify the local edition. Preserve the shared checkout's unrelated changes and existing story data. Do not restart services.

## Architecture choice

Use first-class world definitions and a small shared engine evaluator. Reuse existing variable conditions, all/any logic, read-only variable permissions, and state snapshots.

An alternative is storing route flags entirely in Variables and configuring them through Behaviors. That can express simple stories but does not provide a reliable terminal-state contract, ending presentation, or discoverable authoring UI. The new tabs should author explicit entities; they should not be aliases for opaque JSON variables.

Do not select routes or ending IDs by parsing narrative prose. The model can propose ordinary permitted stat changes; existing validation and behaviors govern their application. The shared engine resolves route and ending conditions from the resulting state.

## World definitions

Add typed `routes` and `endings` collections to `WorldDefinition`, with schema defaults of empty arrays, plus `settings.storyStructureEnabled`, defaulting to true.

Each route contains:

- A stable ID, name, enabled flag, and numeric priority.
- Creator-written narrative guidance for the active route.
- Variable conditions and all/any logic.
- A flag controlling whether entering this route locks it until rewind or a new session; default false.

Each ending contains:

- A stable ID, name, enabled flag, and numeric priority.
- Optional route IDs restricting eligibility; no restriction means any route.
- Variable conditions and all/any logic.
- A fixed outcome description.
- Presentation mode: `authored` or `ai`.
- Creator prose for authored mode, or writing guidance for AI mode.

Empty route conditions mean the route is always eligible. New endings start disabled until the creator deliberately enables them and supplies a valid outcome and presentation. Enabling an unconditional ending requires an explicit editor control so adding an empty ending cannot accidentally finish a story.

Higher priority wins. Equal priorities resolve by stable ID, so iteration, reload, or editor reorder cannot randomly change the result. The editor states this rule. Once an ending is selected, changing live stats cannot replace it.

## Session state

Add a typed engine-owned `story` field to `GameState` containing:

- An active-route record with its ID, name, guidance, entry turn, and whether it is locked.
- Status: `playing`, `ending-ready`, or `completed`.
- When selected, an ending record with its ID, name, fixed outcome, presentation mode, required prose/guidance, selection turn, and a stable ending-operation ID.
- The completed ending's persisted presentation, when available.

This field is outside ordinary model-writable variables. AI directives, sandbox variable setters, and ordinary session-state patching cannot directly choose routes, set an ending, or mark a story completed. The evaluator and authenticated history-restoration paths own it.

Selected route and ending records capture their authored definitions. Later edits, deletion, disabling, or condition changes do not silently rewrite those records. New eligibility uses the current world definition. A locked route remains locked even if its source definition stops qualifying or is removed; an unlocked route can change when another eligible route is selected. Re-selecting the same route ID retains its captured guidance. Rewind or a new session permits a new selection.

Switching the world to Open-ended prevents new route/ending selection and route-guidance enforcement, but does not erase an ending already selected or completed. A player can rewind to a pre-ending state to continue open-ended play. Re-enabling structured mode evaluates future transitions from the restored state.

Every message/swipe snapshot, checkpoint, branch, and rewind carries story state. Replaying an older turn restores the corresponding route and completion status. Regenerating a historical message does not overwrite a later live story state.

Existing storage prunes old message/swipe snapshots. If story structure has been selected and the requested historical snapshot is unavailable, reject a rewind or branch that would pretend to reconstruct that state from the current route/ending. Return a clear unavailable-state error and preserve the live session. Valid stored checkpoints remain usable. Stories without selected structure retain their existing behavior.

## Evaluation and turn completion

1. Resolve route eligibility from validated state when creating/loading a session and before constructing a gameplay prompt. Resolve again after a completed turn applies permitted AI effects and existing rules/behaviors.
2. Keep a locked route. Otherwise select the highest-priority eligible route. If no route currently qualifies, retain the existing route; a fresh session remains in the common story before entry conditions match.
3. Check endings after resolving the route. Consider enabled endings whose route restriction and conditions match; select exactly one using the same priority rule.
4. Capture the selected ending as `ending-ready`. The ending result is engine-owned and cannot be changed by the prose model.
5. Deliver the ending as part of the turn-completion workflow. Authored mode uses the saved prose without an image or language-model call. AI mode makes one closing-prose request using the selected outcome, current route, and scene context. This request cannot choose a different ending or apply additional stat changes.
6. Persist the ending presentation once, clear ordinary story choices, and atomically mark the story `completed`. Reloading or redisplaying an ending uses the saved presentation.

For AI mode, qualification can happen after the ordinary response changes stats. A closing-prose request may therefore be an additional model call on that ending turn. It uses the player's selected model and existing authorization, usage accounting, cancellation, and session locking. No background image generation is involved.

If closing prose fails or is cancelled, preserve the selected outcome and completed scene as `ending-ready`, show the error, and offer **Retry ending**. Retry requests only the missing closing prose; they do not resend the player action, rerun the completed scene, or select a different outcome. Concurrent or repeated completion requests cannot append duplicate endings or double-charge an already completed operation.

Persist the completed scene and pending ending operation before requesting closing prose. Give each provider invocation a separate attempt ID and usage record. A user-requested retry is a new provider attempt and follows existing usage-accounting policy for tokens actually consumed; idempotency does not make consumed retries free. Successful presentation persistence is a compare-and-set transaction tied to the ending-operation ID and the session's current history revision. A late result after rewind, branch, swipe, or another successful completion cannot mutate the selected history. Only one presentation is committed for an operation.

Only a successfully persisted ending is `completed`. Normal sends, continuation, and choice generation are rejected while an ending is pending or completed. Rewind, checkpoint restoration, and branching to a prior active state remain available. An ending is not silently reopened by regeneration; the selected historical snapshot determines which operations are eligible.

An AI-written ending fixes the recorded outcome, not the exact wording. The generated presentation receives explicit outcome constraints; a model can still write contradictory prose. Provider/format failure must remain retryable, and the UI must never change the engine's recorded outcome to match an unreliable response.

Validate closing output after parsing: require nonempty prose and reject choices, state-changing directives, or route/ending-selection directives. Speaker and ordinary display markup can remain. Rejected output does not complete the ending. Do not add an automatic semantic-judge model call in this first version.

## Prompt and interface integration

- Inject only the active route's guidance during ordinary play. Do not expose every possible ending or its unlock conditions in the gameplay prompt.
- During closing prose, inject the selected ending's fixed outcome and writing guidance. Require a conclusion, no player choices, and no further plot advancement beyond that outcome.
- Classic, VN, and custom roots receive the same read-only story status and active-route/selected-ending information through the shared runtime contract.
- Show a shared ending status/error surface. Suppress ordinary input and choices for `ending-ready` and `completed`; expose retry only for a failed pending ending.
- Provide a shared host surface so an older or independently written custom root still shows ending status and can retry. Server enforcement remains authoritative even if a custom root calls an obsolete send API.
- Ordinary dialogue parsing, persona identity, sprite handling, and VN paging stay unchanged. Stage clicks never initiate another story turn after an ending.

## Editor and creator-agent integration

- Advanced editor: separate Routes and Endings sections under a shared Story category, visible for every interface.
- Simple editor: reuse the same authoring panels behind a compact Story selector rather than hide the feature in the advanced editor.
- Show the shared structured/open-ended setting in both panels. Disabling it preserves definitions for later re-enabling.
- Reuse the existing condition editor and all/any controls. Support creation, editing, deleting, and prioritizing definitions; ending route restrictions use stable IDs.
- Validate missing condition variables, broken route references, duplicate IDs, and incomplete enabled endings. Removing/remapping a variable or route must leave a visible validation issue rather than silently broaden an ending.
- Extend Studio authoring/schema tools and world save/merge/diff/review paths so creators can author the same entities manually or through the assistant, without bypassing validation or published-world review.
- Guest and read-only editor behavior stays enforced.

## Integration seams confirmed in the current source

- Engine types/schema: `packages/engine/src/types/index.ts`, `packages/engine/src/world/schema.ts`, `packages/engine/src/index.ts`.
- State and conditions: `packages/engine/src/state/game-state-manager.ts`, `packages/engine/src/state/condition-evaluator.ts`.
- Prompt and gameplay: `packages/engine/src/prompts/prompt-builder.ts`, `packages/server/src/routes/messages.ts`, `packages/server/src/routes/sessions.ts`.
- Snapshots/history: session message snapshots and swipe state, `packages/server/src/lib/regeneration-state.ts`, checkpoint/branch/revert paths.
- Editor: `packages/app/src/stores/editor.ts`, `packages/app/src/features/editor/editor-shell.tsx`, `packages/app/src/features/editor/quick-create-editor.tsx`, shared `components/condition-editor.tsx`.
- World-change review: `packages/engine/src/diff/world-diff.ts` and existing server world save/update guards.

## Verification required

- Engine tests: route priority and locks, all/any and variable-reference conditions, invalid references, ending route restrictions, deterministic ties, default/disabled behavior, and idempotent ending selection.
- Lifecycle tests: authored endings need no provider call; AI ending success/error/retry; no duplicate player action or ending; terminal send/continue/choice rejection; concurrent ending completion; reload and old-world compatibility.
- Provenance tests: rewind, checkpoint restore, branch, latest and historical regeneration, selected swipe, pruned snapshots, late closing results after history changes, and creator definition changes after a route/ending was selected.
- Authoring tests: both editor modes, conditions, structured/open-ended toggle, validation, import/export, optimistic merge, and Studio changes.
- Browser QA: mobile 390px and desktop 1440px; Routes/Endings available for Classic and VN; authored and AI ending status in Classic, VN, and a minimal custom root; loading/error/retry and no normal continuation after completion.
- Typecheck, focused lint, relevant tests, and local-edition build. Mock providers during QA; do not consume live paid generations or modify existing player stories.

## Review status

This is a proposed design for review. No route or ending product code has been changed yet. After written-design review, create the implementation plan, review its execution method, and implement with serialized edits in the shared checkout.
