# Shared Codex Studio images

Run approved Studio image requests through the existing host Codex ChatGPT login, independently of the selected agent profile. GPT-6.1 Sol with xhigh handles the native image-generation request. Keep the Studio agent default as GPT-6 Luna Max. Reuse the existing proposal, cancellation, image validation, request deduplication, quota preflight and owned asset storage flow. Use the shared Codex image default when enabled; explicit ComfyUI/Forge Neo requests remain available.

Work sequentially in the current checkout with scoped baseline copies; preserve unrelated changes.

- [x] Add failing native image tests for exact Sol/xhigh, ChatGPT authentication, provider capability, successful image bytes, failure/no-image/malformed output, cancellation and timeout. Explicitly disable native image generation in ordinary Studio text/tool turns so it cannot bypass creator confirmation.
- [x] Implement the isolated native image helper and shared Studio image service. Reuse durable owned storage, preflight and replay protection. Persist Codex provenance and migrate only the generated-image provider constraint.
- [x] Advertise Codex image availability to every agent profile; select the shared image default for proposals and retain explicit configured alternatives. Display shared Codex/Sol/xhigh identity on the existing proposal card.
- [x] Run focused tests, checks, build and read-only review. Activate through the existing service workflow and verify an actual approved image with an alternate main-agent profile, plus desktop/mobile proposal presentation. Clean up temporary QA data.

Exact Sol model and xhigh must be offered by the account; no fallback. Codex owns credential refresh. Reject provider filesystem paths, unsupported native actions and invalid/missing image output. Generate one image per confirmation and never retry generation automatically after submission. Existing story/profile selections remain independent.

Verified: 57 focused tests pass; four-package build passes; native Codex generated a valid transparent PNG while the main profile was DeepSeek. Desktop and mobile show Sol/xhigh; the mobile edited NSFW prompt was blocked with no asset and a persisted refusal, without calling the main agent again. Temporary QA world/account/image and cookies were removed; original owner profile selections restored. Server typecheck still reports the pre-existing Pool/PGlite close test error; the broader image suite still has its existing fourth-request rate-limit test failure. Changes remain uncommitted.

## Chat reference images follow-up

The user wants uploaded image references in agent chat to reach Codex image generation. Reuse the existing chat attachment button and storage flow. Carry up to five uploaded reference images from the current user request into the confirmed Codex proposal, show them on the proposal, and read only validated storage keys belonging to that user. Send actual inline image inputs to both the image-disabled NSFW checker and native generator; never silently ignore an upload or unsupported provider. Keep prompt edits, confirmations, replay protection and cancellation.

- [x] Add reference forwarding, ownership/size validation and NSFW-reference regressions.
- [x] Wire chat references through stored proposal and native helper, including preview and clear upload errors.
- [x] Build, review and verify actual reference upload/generation plus mobile preview and NSFW reference blocking; clean up QA data.

Reference verification: 74 focused tests pass, including native prompt/reference classification, ownership, harness retry persistence, known text-only provider handling and unsupported batch rejection. All four build tasks pass. A real paperclip upload was forwarded to native Sol/xhigh, with a matching blue-star PNG from the gold-star reference; desktop preview, reload, mobile touch approval, upload-failure draft/reference retention and no agent dispatch passed. A live mobile NSFW prompt edit with a reference was refused, persisted and saved no image. NSFW reference rejection is covered by native protocol regression fixtures; no explicit NSFW visual was used in live QA. Final served batch guard returns 400 instead of omitting references. QA uploads, generated image, account, profiles, conversations, world and cookie were removed. Original account was not modified during reference QA; an external profile change observed since an older snapshot was preserved. Health is 200. The existing Pool/PGlite close test type error remains; source changes remain uncommitted.
