# State guard provider recovery implementation plan

Goal: fix shared correction failures for existing and new accounts while retaining strict state validation and saved-state rollback.

Evidence: the reported saved attempt contains missing_receipt/provider_error. A non-mutating replay times out under the guard's 20-second limit; the same endpoint completes beyond that limit. Shared admin transport discards actionable JSON-mode rejection details, preventing bounded format negotiation.

Constraints: preserve account choices, credentials, authored stories, and state; no automatic acceptance of invalid corrections; 180-second overall deadline and cancellation still apply. Work in the active local checkout to preserve and deploy existing uncommitted configuration.

## Shared repair pipeline

- [x] Add failing behavioral regressions for a valid correction arriving after 20 seconds and shared admin JSON negotiation for existing/new accounts.
- [x] Preserve fixed safe provider categories, extending the existing JSON negotiation across inherited providers without exposing upstream diagnostic bytes.
- [x] Raise the correction deadline to 90 seconds bounded by the remaining 180-second turn deadline.
- [x] Run focused isolated guard/provider/account tests, full server suite, build and typecheck.
- [x] Replay the affected frozen draft without saving story/state/billing mutations; verify every existing account inherits a usable correction provider and new signup receives guard defaults.
- [x] Restart the authorized local preview, verify health and loaded bundle, and report actual results and limitations.

Results: 244 focused tests passed, one hosted-only test skipped; actual signup characterization passed. Live frozen-draft repair passed with three validated updates. All five existing accounts resolve the shared BYOK guard provider. Server bundle built and preview restarted with zero active generations; health is ok, memory ready. Broad checks are not green and are recorded separately in the investigation artifacts.
