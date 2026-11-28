# Little Idot persistent task runner

The creator approved a mini-Codex style workflow: keep working toward the complete requested outcome, verify it, recover from genuine stalls, and work with other supported models. Implement this in the existing shared Studio loop and tools, without adopting a Codex-only API or changing the creator's chosen main model/reasoning settings.

## Behavior

- Editing tasks preserve the original user request, an append-only requirement checklist, concrete checks and verification results in agent_runs.context. Normal questions retain normal answers. Model-generated claims alone cannot satisfy concrete checks.
- Add shared tools to upsert task requirements and inspect their actual current status. Checks cover saved world values, native entities and roles, virtual source files and validation. Unsupported/uncheckable requirements remain explicitly pending; do not invent a pass.
- Recheck completion against the latest saved working world. Record which checks were run and which failed. Requirements and their current result survive compaction, stream loss and explicit resume. Existing acceptance coverage predicates remain supported and are also enforced.
- Observe real tool results, saved world revisions and verified requirements. New useful reads count; token streaming alone does not. Keep a bounded fingerprint history. Repeated unchanged outputs, repeated failed writes and cycling saved states trigger recovery instructions, then a resumable stalled outcome after bounded unsuccessful recovery. Replace the old automatic three-read stop.
- Continue beyond the old fixed 50-step and 30-minute boundaries while healthy progress is being made. Checkpoint at every iteration. Optional per-task step limits pause the task with its remaining checklist; existing credit accounting, user Stop and provider request timeouts remain authoritative. Do not label interrupted, stalled, superseded or unfinished work completed.
- Present task status/checklist and an explicit Continue action for a resumable pause. Keep existing credit pause and ask-user flows. Resume must claim the exact owned run under the world lock, prevent concurrent workers, reload current world state and reverify rather than trust stale evidence.
- Completion means supported checks passed for the requested requirements plus existing validation gates. Semantic/aesthetic quality still depends on the selected model and available inspection tools; expose verification limits honestly. Preserve existing card content, editing locks and paid-call journals.

## Compatibility

Use common ChatMessage/ToolCall/ToolResult interfaces and ordinary tools exposed to every supported tool-capable provider. No reliance on OpenAI Goals, Responses-only state, JSON response mode, proprietary conversation IDs, or a second paid judge. Existing strict recovery of complete text-serialized tool calls remains available; malformed/free-form tool-looking prose remains non-executed. Persist task state as versioned JSON and inject a compact task summary after compaction for all providers.

## Implementation choices

Retain database status compatibility: resumable task pauses use awaiting_user with an explicit task outcome in context. Completed is reserved for verified completion or a normal informational reply. User stop/supersession are tracked separately. No schema migration is needed for versioned task context. Limits default to continuing while useful work progresses; a creator can supply an optional step budget. All mutations and resume operations remain serialized by the existing world/run ownership mechanisms.

## Verification

Pure tests for safe bounded schemas, live checks, non-forgeable verification, append-only requirements, normalization and state/result fingerprints. Real shared-loop tests with fake normalized tool-call and text-serialized providers for >50 useful steps, recovery after repeated reads, failed writes, completion refusal, compaction/resume and old acceptance gates. Browser QA at mobile/desktop with safe temporary fixtures and no real model or image-generation calls. Build relevant packages, keep unrelated baseline failures separate, activate only while existing work is idle.
