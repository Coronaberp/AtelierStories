# Illumi production workflow

## Intent

Make a creator's natural-language request drive a dependable production workflow. Illumi should resolve project references and asset targets, create work with explicit context, group related work under one task, integrate exact requested outputs, verify the result, and summarize it clearly. The existing Studio split-pane stays in place.

## Goals

- Automatically select owned character, environment, and style references from the current project, and label their roles for image generation.
- Keep references optional to override. Show them as removable chips on the generation activity.
- Treat one agent run as the parent task and its image jobs as durable child work with exact asset context and current status.
- Batch independent jobs and asset assignments; let deterministic code handle literal map inspection, ID validation, ownership, status aggregation, and post-assignment verification.
- Automatically attach generated images only when the target is exact and still empty. Preserve existing work and create a rollback snapshot before changes.
- Apply bounded concurrency and bounded retry rules, retain successful outputs, and show terminal failures as failures.
- Summarize multi-asset requests by outcome, with the detailed per-image activity available on expansion.
- When Illumi needs a human decision, use a structured question card with optional choices and a free-text answer, and resume the same conversation from that answer.

## Workflow

The existing agent run is the task identity; no separate orchestration service is introduced. Its production phases are derived from persisted run and image-job state:

1. **Understand**: read the current project maps and the user's request.
2. **Prepare**: resolve a typed target, owned references, and project style guidance.
3. **Execute**: queue independent image jobs within fixed concurrency and retry bounds.
4. **Integrate**: batch-assign successful images whose target is exact and still unassigned.
5. **Verify**: read the resulting maps and confirm each requested target points to the saved asset.

Each job stores its target type, entity IDs, scene/period or character/expression, reference roles, and assignment outcome next to its existing status and saved asset IDs. `generation_jobs` remains authoritative for each child state; the parent summary is derived from its child jobs and the completed agent run.

## Reference selection

- Prefer an exact character portrait; fall back to the canonical `normal` sprite, then the first literal sprite variant.
- For a named scene, select its existing period image; if the requested period is absent, use another period from that same scene as the environment reference.
- Read enabled `style` entries for written art direction and an explicitly attached style image. If there is no explicit style image, use one stable existing project background as a style sample.
- Keep references owned by the current card/library, deduplicated, and capped at five. User uploads and manually supplied owned references remain supported.
- Label each image as `identity`, `environment`, `style`, or `creator reference`. Give the image model explicit per-reference instructions and include style-entry text as prompt guidance.
- Do not infer a target from an ambiguous name or write into custom executable asset maps.

## Integration and recovery

- Exact background period, sprite expression, or character portrait targets can be attached automatically after successful generation.
- Re-read the current working schema before integration. If the target became occupied or the managed map is unreadable, preserve the generated image in the library and report it as unassigned; never overwrite a creator's newer assignment.
- Apply all eligible outputs for a completed task together, create one pre-change snapshot, save through the existing working-copy gate, and verify the literal mapping afterward.
- Permit at most two automatic retries, and only for known pre-submit capacity or rate-limit failures. Do not retry storage limits, invalid references, unsafe requests, ambiguous targets, or failures where submission may have occurred without an idempotent recovery key.
- Bound scheduled work to three globally active jobs and two active jobs per creator. A retry exhaustion or permanent failure becomes terminal and is reported with its real error code.

## Creator experience

- Keep the existing split-pane and detailed traces. Add compact role chips and allow their removal while a job is queued.
- Show a task summary such as “6 images · 6 assigned · 6 verified”; expand it to inspect each image, target, prompt, reference, and failure.
- Preserve the existing cancellation and history/rollback controls.
- Render `ask_user` as an accessible answer card. Show up to four selectable options, plus a free-text response, and continue the existing conversation with the selected answer.

## Constraints and calls

- This request authorizes implementing the six priorities and the additional structured question UI.
- Preserve current provider and safety policy: owned visual references use Codex, and image-generation safety checks apply to prompts and every selected reference.
- Keep history as the existing snapshots/rollback mechanism; use one snapshot for an automatically integrated batch.
- Do not introduce a new queue product, orchestration service, or redesign of the Studio layout.
- Keep source changes uncommitted in the existing shared checkout, which already contains unrelated working changes.
