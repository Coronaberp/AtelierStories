# Provider cost controls implementation plan

**Goal:** Honor background thinking opt-outs through CheaperInference and stop invisible repeat spending while retaining auditable provider attempts.

**Architecture:** Keep story settings unchanged. CustomProvider applies DeepSeek's supported thinking toggle only on DeepSeek or CheaperInference routes. Completed empty replies terminate with their original usage instead of silently starting another generation. An owned-provider wrapper persists each HTTP attempt independently of story acceptance or cancellation; this ledger is observational and never deducts credits.

**Constraints:** Preserve saved cards, user settings, classifier routing, authored text, and existing endpoint locks. Unknown tokens/costs remain null. Do not make paid test calls. No commit or unrelated cleanup.

1. Add failing streamed/buffered regressions for CheaperInference background thinking, profile precedence, empty reply spending, retained request IDs/costs, and attempt callbacks across error/retry/cancellation.
2. Fix CustomProvider and add an optional attempt-observer contract. Keep transient HTTP retries; remove automatic completed-empty retries. Verify focused tests.
3. Add idempotent provider-attempt DDL and durable receipt writer. Bind only owned custom providers in both model and exact-profile resolution. Verify isolated database receipts, including failed writes and no duplicate billing.
4. Run relevant provider/routing tests, server typecheck and build. Review the diff. Wait for active generations to drain, preserve served assets, restart AtelierStories, and verify health plus deployed receipt schema.

The two fixes touch the same provider boundary, so implementation is sequential in the shared checkout.

Completed October 17: 107 targeted tests passed; server typecheck and shared/engine/server builds passed. The canonical additive DDL is installed in the live database (18 receipt columns, 3 indexes). AtelierStories was restarted after confirming no active generations, and `/health` reports database OK and memory ready. The frontend index is unchanged and prior assets are retained. See `output/cost-investigation-2026-10-17/fix-verification.json` for evidence and historical billing limits.

For subsequent deployments, apply `PROVIDER_ATTEMPTS_DDL` before serving the new code; the existing delayed schema self-heal is a fallback, not the migration step. The table records provider observations and must not be summed with `usage_logs` as additional charges.
