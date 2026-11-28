# Codex Studio connection implementation plan

> Execute sequentially in this session. Preserve the installation's existing uncommitted work using scoped baseline copies; do not commit unrelated changes.

**Goal:** Default every local AtelierStories account's Studio agent to the host's existing Codex ChatGPT login using `gpt-6-luna` and `max` reasoning. Let each user choose an eligible saved endpoint profile, including their NSFW profile, instead.

**Architecture:** Add a server-owned, opt-in Studio provider that speaks the installed Codex app-server's JSON-RPC protocol. Forward native dynamic tool calls into AtelierStories’ existing tool and proposal handling, then return verified tool results to the same suspended Codex turn. Sessions are scoped to user/world/conversation/run, expire after ten minutes of inactivity and close on completion, failure or cancellation. Approval preflight checks native session availability before host side effects and extends its lease while approved work completes. Codex does not edit files or execute Studio mutations itself. Profile selection persists per user and always resolves that profile's configured default model.

**Constraints:** Enable only in local edition, shared by all local accounts as explicitly requested. Preserve story and NSFW endpoint selections. Require ChatGPT authentication and the exact requested Codex model and effort; no model fallback. Let users select only eligible profiles they own, plus the installation's configured NSFW default. Never expose or copy Codex authentication credentials. Restrict built-in tools and inherited external integrations. Preserve cancellation and make failed/interrupted streams explicit.

- [x] Write and run failing provider tests covering native tool handoff, text completion, interrupted streams, wrong authentication, cancellation and timeout.
- [x] Implement the Codex provider with a bounded subprocess lifecycle, isolated working directory and native tool events, including steering and run-specific cancellation.
- [x] Test and implement global local defaults, owned profile selection, and public profile-choice routes; reject missing, incomplete and foreign profiles.
- [x] Display the profile picker, selected configured model and Codex Max reasoning in Studio.
- [x] Run focused provider/routing tests (43 passing) and builds (four tasks successful). Server typecheck remains blocked by the existing messages-state-isolation.test.ts Pool/PGlite close error. Broader suite has failures and stalled in memory tests.
- [x] Enable the shared connection, restart the installed service, verify served UI on desktop/mobile, and run a real read-only Studio tool request on a temporary card.

**Live verification:** Owner and fresh ordinary-account profile routes both resolve Codex GPT-6 Luna with Max. A real Studio request invoked `grep_world`, resumed the same native turn, returned the expected marker and completed with its schema unchanged; the database records `codex/gpt-6-luna`. Browser checks at 1440×900, 390×844 touch and 844×390 touch switched NSFW and saved profiles, verified their configured models and selection persistence after reload, and returned to Codex Max. Landscape menu height follows the available viewport; native touch scrolling reaches the final profile. No browser page errors. Owner story/NSFW selections and QA story/NSFW slots remained unchanged. Temporary account, world, profiles and cookie files were removed. Final build passed all four tasks; service health returned HTTP 200. Changes remain uncommitted.

**Review focus:** Multiple simultaneous tools, image attachments, new steering and updated host context, stream failures after partial output, process exit/cancellation, run isolation, expiration before approved writes/image jobs, and profile ownership. Read-only review found no remaining critical regressions after fixes; real native tool-result continuation and turn steering passed.
