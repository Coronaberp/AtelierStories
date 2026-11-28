# Studio task runner implementation plan

Approved by the creator's request to implement the proposed persistent, verified workflow with compatibility for other models. Work sequentially because shared state/tool/route/client interfaces depend on one another. Preserve the dirty shared checkout and existing provider/credit/steering flows. Do not commit or invoke real providers during verification.

- [x] Add versioned shared task types/schema; server checklist checks, safe entity/value/file verification and bounded result/world progress monitor. Test first, including unchanged/cycling writes and legitimate new results.
- [x] Expose provider-neutral task tools and instructions. Persist requirements/results and inject compact task state into each provider context. Preserve old acceptance criteria and normal question behavior.
- [x] Integrate progress/recovery/completion into all shared-loop exits. Remove three-read and duplicate-write completion stops; extend healthy work beyond step windows; replace absolute worker timeout with liveness and optional explicit budgets. Preserve task status through billing/checkpoint/steering/shutdown/user-stop paths.
- [x] Add owned, fenced explicit task resume and public task status in run APIs/SSE. Add compact checklist/pause/Continue UI and optional step limit; scope client state and reconnect handling to the right world/conversation/run.
- [x] Run focused module/shared-loop/provider compatibility tests, builds, typechecks and lint. Exercise >50-step fake runs, real save/checklist persistence and safe mobile/desktop browser QA. Review final paths, activate only when idle, inspect rendered results and delete temporary fixtures.

Artifacts: /var/home/staygold/jelavu/output/studio-task-runner-2026-10-16/


Priority steering: fixed cross-conversation cancellation before finishing the runner. New starts replace only their own chat's worker; navigation detaches the view; explicit Stop checks ownership. Worker saves are serialized and reject stale working schemas, including held edits. Credit/approval/image-notification scopes now match the conversation. Deployed that correction independently and verified the former two-Stop browser reproduction no longer cancels either chat at 390px or 1440px.

Current verification: 142 focused regressions passed before the last source review; core/resume/loop checks cover >50 useful steps, serialized calls, refusal of unsupported completion, bounded recovery, user questions, budget pauses and fresh resume fencing. Three existing server test-file type errors remain outside this change. Final build/browser/activation evidence will be recorded in the artifact directory.


Completed and activated while no real agent/image/story generations were active. Final task/steering checks: 38 passed; paid-checkpoint/text-compatibility checks: 25 passed; client checks: 7 passed. Browser QA at 390px and 1440px passed for independent chats, explicit Stop, reattachment, persisted checklists, fresh-worker Continue, step-limit submission and budget-pause recovery. Builds and app lint/typecheck passed. Server typecheck reports only the three documented unrelated test-file errors. Served entry bytes match the built app. Temporary QA cards were removed. Provider output was simulated; no paid provider/image calls were submitted. See output/studio-task-runner-2026-10-16/verification.json for evidence and exact limits.
