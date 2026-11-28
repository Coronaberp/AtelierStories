# Studio Agent Project Intelligence and Safe Completion

## Intent

Give the AtelierStories Studio agent a reliable way to understand a whole world before it edits one part, carry a multi-step task through to explicit acceptance criteria, and make its work easy to reverse. The user-facing surface stays in the existing Studio agent conversation and activity trace.

## Goals

1. Report missing VN scene periods, character portraits/sprites/lore, and route endings.
2. Let the agent compare character descriptions with assigned images and compare background palettes/styles using its existing image-reading tool. Reports must identify the assets it actually inspected and must say when image inspection is unavailable or incomplete.
3. Return a navigable, evidence-bearing dependency graph for scenes, image assets, entries/lore, variables, characters, routes, and endings.
4. Run a deterministic preflight for structural references and owned image assets before Studio playtest or export. Definite errors block the action; warnings are shown and may be continued past.
5. Have the agent propose a bounded bulk plan, use existing write approval for large edits, and use the existing image-batch confirmation before generating multiple images.
6. Put a direct Undo action on the agent activity for a run with applied changes. It restores the earliest before-change snapshot for that run; the existing restore endpoint saves the current state first, so Undo remains reversible.
7. Support explicit, persistent acceptance criteria during an agent run. Criteria cover scene-period coverage, character asset/lore coverage, declared variable IDs, and a clean preflight. The agent cannot report completion while supported criteria remain unmet; it either continues, yields for a user decision, or reports the unmet criteria when the run limit is reached.

## Product behavior

- The completeness and preflight results are deterministic. They distinguish errors from warnings and include entity IDs, the observed value, and a practical repair hint.
- A visual consistency audit is model-assisted, not a claim from filenames or metadata. The agent receives the character description and image references, calls `view_image`, then reports only mismatches it could inspect. Background comparisons are grouped and bounded so the agent does not load an unbounded image set in one request.
- Dependency edges include provenance (`direct` or `inferred`) and a short evidence field. Inferred name matches never masquerade as explicit authored links.
- VN background scenes are the scene keys in the managed `scenes.ts`/`openingScenes` maps, including Global and greeting-specific maps. Spatial `WorldDefinition.scenes` are represented separately and are not assigned day/evening/night periods unless they have explicit VN background bindings.
- Character coverage starts from unified `WorldEntry` records with `role: "character"`; portrait is `entry.portrait`, sprite coverage comes from the managed VN sprite map, and lore coverage requires authored non-empty character content or an explicit lore link. An explicit lore link is `memory.links[].targetId` matching the character ID on a `lore` or `plot` entry. Keyword/name similarity alone is not a link.
- The bulk planner reports its target count, ordered steps, requested assets/variables, and acceptance checks before applying changes. Existing confirmation and approval flows remain authoritative for image generation, deletion, TSX, settings, and large write batches.
- Acceptance criteria are structured and stored on the current `agent_runs` record, so resume/recovery retains them. Supported predicates are re-evaluated against the current world after writes and before normal completion.
- Rollback is offered only when the run has an earliest `world_snapshots` row. It restores the world schema through the existing rollback endpoint, which first backs up the current schema and preserves the published-world review gate. Images and other reusable library assets remain in the library.
- No new dependency or image-generation provider is introduced. Visual checks use the existing image capability; worlds with custom, non-literal VN asset code receive an explicit “cannot inspect automatically” result rather than a guessed graph.

## Preflight findings

Preflight covers the existing world validator plus VN-specific checks: missing or unreadable scene/sprite maps; unresolved owned `@asset:` references; missing scene-period assignments; invalid or duplicate variable IDs; unknown variable references; uncovered routes; and existing route/ending schema errors. A route is covered when an enabled valid ending has no `routeIds` (global) or includes that route ID. Uncovered routes are warnings because this structural scan does not solve arbitrary condition satisfiability. A custom asset map that cannot be safely parsed is reported as an analysis limitation, not rewritten.

## Non-goals

- Automatically generate or assign assets just because an audit found a gap.
- Guess character identity from image filenames alone.
- Treat approximate text matches as authored dependency edges.
- Change published material outside the existing review gate.
- Promise that an agent run reaches every criterion when generation, credits, permissions, or the iteration limit prevent it.

## Implementation calls

- Extend the existing server-side Studio tool flow instead of adding a separate agent service.
- Reuse existing agent approvals, image-batch confirmation, before-run snapshots, snapshot history, and restore behavior.
- Keep visual reasoning in the existing multimodal agent request and keep structural analysis deterministic in server code.
- Use the existing Studio design system and default layout; no new standalone dashboard is required.
- Preserve unrelated changes already present in the working tree.
