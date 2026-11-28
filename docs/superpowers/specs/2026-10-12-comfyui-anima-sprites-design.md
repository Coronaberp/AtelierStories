# Local ComfyUI Anima sprite generation

## Intent

Let Illumi create VN character sprites locally through the existing Podman ComfyUI service, automatically use owned project references, remove generated backdrops with chroma and segmentation, and save/assign the resulting transparent PNG through the existing image-job and asset paths.

## Existing environment

- The running `comfyui` Podman container exposes ComfyUI 0.37.0 at `127.0.0.1:8188` and the RTX 5060 Ti 16 GB.
- Its live model catalog contains 23 Anima diffusion models, `anima-turbo-lora-v0.2.safetensors`, `anima-incontext-character.safetensors`, the matching Qwen text encoders, Qwen Image VAE, Anima in-context nodes, and the BiRefNet/RMBG nodes.
- ComfyUI's installed Anima blueprint pairs `UNETLoader`, `CLIPLoader(qwen_3_06b_base, stable_diffusion)`, and `VAELoader(qwen_image_vae)`; its standard sampler is `er_sde/simple` at 30 steps and CFG 4.
- The production path already has authenticated image settings, durable configured jobs, owned asset references, role-labeled UI chips, exact VN sprite assignment, and transparent PNG validation. Its current ComfyUI provider only accepts a user-pasted workflow and its sprite cutout only removes edge-connected green.

## Product behavior

- Add a built-in Anima VN-sprite mode to the existing ComfyUI profile. Keep custom API workflows, Forge Neo, and Codex behavior available and unchanged for their supported requests.
- Discover selectable Anima models from the configured ComfyUI instance at request time. The creator can change the model on the queued image card during a short preparation window; the recommended default is the best locally benchmarked combination.
- Keep generation asynchronous and owner-checked. The existing `generation_jobs` row remains the source of truth. A local ComfyUI generation runs one-at-a-time globally; other work remains queued and visible as queued.
- Continue resolving identity/environment/style references through existing project ownership checks. For local Anima sprite jobs, upload those validated reference bytes into ComfyUI and apply their role-aware conditioning. Never use a caller URL or a raw filesystem path.
- Analyze the canonical identity image when available and select an adaptive saturated chroma color in Lab space. Use a plain-color sprite prompt with that exact color.
- The reusable workflow saves the untouched generated image, BiRefNet mask, and BiRefNet-refined foreground image. The server fuses the matte with whole-image chroma confidence, including enclosed gaps. A canonical identity palette can protect details matching the requested key when the observed generated backdrop differs; a detected backdrop hue cannot protect itself by appearing in a contaminated prior sprite.
- The matte checker finds disconnected foreground components. It keeps small details intact, but marks sizable detached fragments for review and prevents automatic slot assignment.
- Store both original and final PNGs as private owned assets. Keep the final transparent sprite as the job result and record model, seed, sampler, scheduler, LoRAs, dimensions, reference IDs/roles, chosen chroma, processing metrics, runtimes, and review state in source metadata.
- Mark suspect cutouts for review and withhold them from automatic slot assignment. Valid results continue through existing exact-target assignment and verification.
- Natural-language sprite tasks use the existing tool and job queue. Requests with several expressions become independent jobs sharing the same identity reference and bounded local GPU slot; each successful target is assigned to its requested character/expression.

## Defaults and compatibility

- No Anima Turbo checkpoint is installed. The local Anima Turbo LoRA is applied at strength 1 to the locally installed Anima checkpoints; the default `anima-base-v1.0.safetensors` was selected after visual review. Use 8 steps, CFG 1, `er_sde/simple`; Euler remains available for comparison.
- Use 832x1216 latent dimensions for thigh-cut sprites, batch size 1, and a reproducible random seed persisted with the job. User-selected installed checkpoints are passed only after server-side catalog validation.
- Pair Moonstone/Sunstone model variants with their matching local text encoder; use the official Qwen 0.6B Anima encoder for the other candidates. Use the official Qwen Image VAE.
- Use the Anima in-context node pack and its installed character LoRA only when references are supplied. Treat identity consistency as an objective, not a verified guarantee; report the tested limitation.

## Cutout and validation

- Use the generated image's border/corner clusters to estimate the actual backdrop and compare it to the requested chroma in CIELAB.
- Fuse soft chroma likelihood with BiRefNet confidence over every pixel. This removes interior background pockets even when the mask calls them foreground. Protect requested-key-colored outfit details only when they appear in the canonical identity palette and differ from the observed backdrop; decontaminate partially mixed edges against the estimated backdrop.
- Validate file decode, expected canvas bounds, nonempty alpha, clear outer corners, plausible foreground coverage, remaining chroma, mask disagreement, disconnected foreground fragments, and alpha artifacts. Preserve generated output but require review when metrics are questionable.
- Produce black, white, gray, and checkerboard QA composites for the real-test artifacts. Do not ship composites as character assets.

## Live verification record (2026-10-12)

- Tested through the already-running `comfyui` Podman container (ComfyUI 0.37.0, RTX 5060 Ti 16 GB). No paid image service or upscaler was used.
- All 23 installed Anima checkpoints completed the same 8-step, CFG 1, `er_sde/simple` red-haired academy-sprite benchmark with `anima-turbo-lora-v0.2.safetensors` at strength 1. Mean end-to-end time was 10.07 s; sampled peak GPU use was 9.6 GiB. `anima-base-v1.0.safetensors` remains the default after visual review for clean VN linework and outfit/silhouette adherence. `nyaIrisAnima_29BV30.safetensors` produced an opaque corner and was flagged for review. All installed checkpoints remain selectable.
- On the default checkpoint, the matched-seed Euler comparison took 8.59 s versus 8.07 s for `er_sde`; visual review favored `er_sde`. Keep 832x1216, batch size 1, 8 steps, CFG 1, `er_sde/simple`.
- A final reference-conditioned happy sprite (seed 846224) completed in 16.99 s including 1.27 s of transparency processing; observed peak VRAM was 8.04 GiB. Its 832x1216 RGBA PNG had transparent outer corners and zero residual backdrop ratio. The requested violet backdrop drifted to pink-purple (Delta E 80.1), which was removed. Black, white, gray, and checkerboard composites were inspected.
- A six-expression batch using one canonical identity reference completed locally at a 16.65 s mean per sprite. Visual inspection found sizable detached image fragments in four outputs; the connected-component review rule now withholds those while retaining small isolated pixels. The clean single-sprite assignment and separate review-withholding path are covered by an isolated database integration test.
- A separate live neutral output (seed 846225) exercised the review path through the production transparency processor: detached foreground ratio 0.00678 exceeded the 0.0015 threshold, so it was saved with `reviewRequired=true` and `detached_foreground_artifacts`. The database integration test assigned the clean happy PNG and withheld a review-marked PNG from the angry slot.
- The job tests confirmed that only one ComfyUI GPU workflow runs across creators while unrelated work remains asynchronous. Existing ownership, provider selection, cancellation, and request-idempotency paths remain in use.
- Identity is not verified as exact. The available `anima-incontext-character` adapter and local conditioning nodes retain broad features but still change details such as outfit panels, badge, and pose. The Podman installation has no trained dedicated style adapter; style and environment images use lower-strength role guidance through the available in-context adapter.
- Server build and application typecheck pass. Server typecheck is blocked only by the existing unrelated `messages-state-isolation.test.ts` call to `.close()` on a `Pool | PGlite` union.

## Verification

- Unit-test model filtering/encoder pairing/workflow construction, upload and output parsing, preparation-window model changes and ownership, palette selection, whole-image pocket removal, edge decontamination, and quality review thresholds.
- Execute real local ComfyUI trials with comparable seed/prompt/settings across installed Anima candidates, and compare Euler with `er_sde`.
- Evaluate red hair, arm/torso gaps, detailed hair/accessories, clothing that overlaps a candidate chroma hue, and multi-expression conditioning from a canonical reference.
- Inspect alpha-channel checks and black/white/gray/checkerboard composites. Record runtime and peak VRAM, and state identity-conditioning limits honestly.
- Focused image-generation tests: 24 passed; Anima workflow, ComfyUI client, adaptive transparency, endpoint safety, and local-image safety tests: 29 passed; configured job integration tests: 8 passed; live assignment/review integration test: 1 passed.
- Server bundle build passed; app typecheck passed; `git diff --check` passed. Server typecheck retains the unrelated `messages-state-isolation.test.ts` union `.close()` error noted above. Do not deploy or commit.
