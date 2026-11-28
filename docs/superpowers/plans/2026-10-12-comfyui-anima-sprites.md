# ComfyUI Anima sprite generation plan

> Implementation of the approved request: local Podman ComfyUI, any installed Anima model selectable per sprite request, adaptive reference-aware chroma, BiRefNet fusion, asset/job assignment, and actual generation verification.

**Spec:** `docs/superpowers/specs/2026-10-12-comfyui-anima-sprites-design.md`

## Constraints

- Preserve the shared dirty checkout and its unrelated changes; do not reset, commit, or deploy.
- Keep existing provider authentication, storage ownership, NSFW checks, job idempotency/cancellation, task integration, and custom workflows.
- One local ComfyUI job at a time. No paid image API or expensive upscaling.
- Do not claim identity consistency without inspected evidence.

## Implementation sequence

### 1. ComfyUI model catalog and reusable Anima workflow

- Add focused tests for model filtering, checkpoint/text-encoder mapping, workflow nodes/parameters, reference role conditioning, and safe output retrieval.
- Add a built-in Anima workflow mode to the existing ComfyUI profile while retaining the custom workflow mode.
- Query `/models/diffusion_models` and available LoRAs through the saved ComfyUI endpoint; expose only installed Anima checkpoint names to the authenticated Studio.
- Build the API graph from validated parameters. Upload only already validated owned references. Save original output and BiRefNet mask as distinct outputs.
- Report queue, execution, output, and cancellation failures as terminal job states. Keep API workflow JSON output as a reusable template artifact.

### 2. Adaptive alpha pipeline

- Add synthetic tests first for Lab-distance chroma selection and complete-image key classification, including disconnected interior pockets and similarly colored foreground.
- Add sharp-based color analysis, border color estimation, soft chroma confidence, mask fusion, edge decontamination, RGBA encode, and objective quality metrics.
- Keep the current Forge Neo green-screen processing path intact; use the new pipeline for the Anima ComfyUI path.
- Reject malformed/empty masks and flag questionable foreground coverage, opaque corners, residual chroma, or mask disagreement for review.

### 3. Durable asset storage and job lifecycle

- Extend generation inputs/proposals/metadata with optional installed Anima model, seed, references, original image, processing metrics, and timings.
- Store original and transparent PNG as owner-checked private assets, committing both together with the request metadata.
- Add model changes only for queued, owner/world-matched Anima sprite jobs inside the preparation window.
- Expose a concise model selector and selected model on the current image activity card; retain typed removable reference chips.
- Enforce one global ComfyUI GPU job while allowing unrelated provider tasks to remain asynchronous. Do not label a terminal failure as generating.
- Withhold review-required assets from auto-assignment; otherwise use existing exact sprite-expression assignment and verification.

### 4. Little Idot sprite requests

- Extend `generate_image` with Anima-specific sprite controls and natural-language help while keeping provider fields/backward compatibility.
- For Anima sprites, physically resolve existing identity/reference bytes from the owner-checked asset library and use in-context conditioning when the local nodes support it.
- Preserve prompt expression, target IDs, and per-job model choice for parallel multi-expression requests.
- Confirm successful assets are assigned to their requested expression; report unresolved failures/review states accurately.

### 5. Real local validation

- Smoke-test the built-in API workflow and the chosen segmentation model in the actual `comfyui` Podman container.
- Compare all installed compatible Anima checkpoints with equal test prompt/seed and 8-step configuration where the Turbo LoRA is compatible. Compare Euler and `er_sde` on the leading candidate; document standard non-Turbo fallback if needed.
- Run the five acceptance image cases from the spec, including a single canonical reference across multiple expressions.
- Inspect functional alpha and four QA composites; record runtime and peak VRAM from container/GPU telemetry.
- Run focused tests, typechecks, and app/server builds that the checkout supports. Report exact results and remaining limitations; leave all work uncommitted.

## Review checklist

- [x] Existing custom ComfyUI, Forge Neo, Codex, auth, and asset paths remain intact.
- [x] Every user-selected Anima model is looked up from the live configured ComfyUI catalog and encoded safely.
- [x] No image reference bypasses owner checks or role metadata.
- [x] Chroma processing removes enclosed gaps without indiscriminately keying similarly colored clothes.
- [x] Both original and final images persist; only valid/review-clear transparent sprites auto-assign.
- [x] Queued/running/failed/succeeded/assigned statuses match the actual durable job and no ComfyUI GPU fan-out occurs.
- [x] Live outputs were visually inspected and measured before reporting quality/runtime claims.

Validation caveat: the server bundle builds and the app typecheck passes. Full server typecheck still reports the unrelated existing `messages-state-isolation.test.ts` error where `.close()` is called on a `Pool | PGlite` union.
