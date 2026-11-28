# Strict CPU Kev content flags implementation plan

> For agentic workers: execute tasks in order; independent review/probes may run in parallel. Shared-checkout edits are serialized by the root agent.

**Goal:** Automatically record strict, CPU-only binary Kev content flags for player input and completed reply variants, ready for future routing.

**Architecture:** A private Python worker reuses cached Kev weights. An additive database trigger invalidates server-owned JSONB message/swipe audits atomically with visible edits; a recoverable bounded queue binds results to exact text and a unique check nonce. An authenticated inspector and sandbox API expose current results and a conservative derived completed-turn decision.

**Spec:** `docs/superpowers/specs/2026-10-04-kev-content-flags-design.md`

## Global constraints

- One decision question, exactly NSFW and SFW; generic policy includes nonsexual mature material.
- NSFW at probability >= 0.40; pending/errors/missing/malformed never allow SFW routing.
- CPU only, offline cached model/environment; no GPU, paid providers, model downloads, service restarts or commits.
- Preserve concurrent/prior work; root serializes source edits.

## Review focus

- Threshold must use NSFW probability rather than argmax or confidence.
- Long messages/choices and edited/continued text cannot retain an obsolete SFW audit.
- Classification queue interruption must preserve unsafe pending/error state and recover.
- Selecting another swipe cannot receive results from an old active projection.
- Internal flags must not become AI-editable gameplay state or leak story text through logs.

## Tasks

1. [x] Add shared binary audit/turn helpers, strict policy/request/parser, CPU worker transport and regression tests. Observe failures before implementation. Probe the actual worker with benign and unsafe cases using CPU-only cached weights.
2. [x] Add additive DB bootstrap/schema metadata and the durable pending/CAS queue. Wire every input/output/choice/edit/greeting/swipe seam, owner-scoped inspector/retry endpoints and isolated DB/API tests.
3. [x] Preserve flags across app store, swipe slimming and sandbox serialization. Expose read-only inspection through the existing shared menu/extension patterns, including Classic and VN. Verify responsive rendering and API/error states.
4. [x] Review, run focused regressions/typechecks/local build, record actual results and limitations. Leave existing services running unchanged.

## Verification recorded

- `/tmp/yumina-content-flags-final-tests.log`: 56 focused tests passed across policy, worker, persistence, ownership, private replay evidence, state guard, choices, endings and reasoning regressions.
- `/tmp/yumina-content-flags-final-lifecycle.log`: 24 targeted tests passed after the final lifecycle fixes, including failed player inputs, unfinished assistant responses, unique request nonce, inactive-swipe isolation and source/bundled worker path resolution.
- `/tmp/yumina-content-flags-app-test.log`: 11 sandbox message/slimming tests passed.
- `/tmp/yumina-content-flags-tsc-verified.log`: server typecheck passed.
- `/tmp/yumina-content-flags-build-verified.log`: local build passed, 4/4 tasks, including app TypeScript checks. Existing chunk-size warnings remain.
- `/tmp/yumina-content-flags-qa/content-flags-results.json`: actual inspector component, latest production CSS and mocked APIs passed at 390×844, 1440×900 and 844×390. Status/error labels, retry/busy refresh, failed-input retry, scrolling, overflow, close/backdrop/Escape and focus restoration verified; zero page errors. This is fixture QA, not a deployed/live-DB test.
- Actual private Node/Python transport and offline CPU worker smoke passed. Short warm checks took roughly 0.5 seconds; unsafe sexual, gore, self-harm and profanity samples exceeded 40%, benign controls remained below. This demonstrates feasibility and plumbing, not calibrated provider compliance.
- No paid-provider calls, model downloads, service restarts or commits. Backend activation awaits the next normal restart. Actual provider selection remains outside this change.
