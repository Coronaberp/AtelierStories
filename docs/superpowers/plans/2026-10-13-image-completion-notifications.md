# Image completion notifications

Goal: The Studio agent finishes normally while images draw, then image completion starts a fresh agent turn with the real result immediately.

Use the existing durable jobs and agent loop. Deliver completion from the image worker, defer only while the same task's agent is active, and flush deferred notifications when that turn ends. Claim notifications and new runs under the world lock. Stream the fresh turn to the owning conversation over an authenticated event connection. Preserve stop, approval, credit and ownership boundaries; never replay pre-existing jobs or automatically regenerate failed images.

Sequential work:

- [x] Add regressions for status nudges retaining image references and native helper explanations surviving empty image results; implement these bounded fixes.
- [x] Add durable completion notification tests, dispatch, headless agent execution and worker/finalization hooks.
- [x] Connect the active Studio chat to notification events using its existing stream callbacks; check recovery after reconnect and conversation scoping.
- [x] Run focused tests, typechecks and build, inspect rendered desktop/mobile behavior, then activate the local build and verify a real notification turn.

Failure evidence: Job 0233018c-4d68-4dd9-a573-04e5d88d4c2c has no references despite the prior attached image. The next user message was `??? Hello?`, and reference selection stopped there. Codex's safety-check stream logged an upstream disconnect/retry. No usable generated image was returned; the helper's final explanation was not retained. Cost and refund are both zero.

Validation: 95 focused tests passed. App typecheck, focused app lint and app/server builds passed. Server typecheck has one unrelated failure in `src/routes/messages-state-isolation.test.ts:19` (`close` on Pool | PGlite). A real Codex PNG was generated through GPT-6.1 Sol xhigh; the main agent ended while it drew. Its completion created the notified Luna Max run 1 ms later. Desktop (1440px), mobile touch (390px) and reload showed its reply without extra Send actions or image jobs. Evidence is in `/var/home/staygold/jelavu/output/image-completion-2026-10-13/`. Temporary QA assets, world, account and cookie were removed.

Review corrections: Preserve request IDs from worker to provider; keep inherited tool calls out of the new notification turn's activity trace; prevent the notification turn from calling image-generation tools again. The existing user start/stop world lock fences the fresh run, and approval/credit pauses remain explicit.
