# VN Status design import and preview values

**Goal:** Let creators copy complete design instructions to another chatbot, import its result, preview it with editable temporary values, then apply the design without editing source manually.

**Authorized scope:** User confirmed Status designs only, provided a complete TSX StatusLayout example, requested JSON of all variables and UI instructions, and requested editable preview variables scoped only to VN mode. Chat and source interfaces are unchanged.

**Source propagation clarification:** Shared VN source improvements must reach existing VN cards without overwriting custom work. Editor-only features are shared automatically; runtime wrapper upgrades use recognized stock-source compatibility snapshots, retaining authored layouts/settings/assets. Import changes only the selected custom layout after explicit Apply, never overwriting other saved files.

**Approach:** Use a deterministic local import, rather than a paid model conversion or a generic Studio editing task. Export a complete contract/current definitions; accept one JSON design package or standalone TSX. Compile without executing code in the host; run candidates only inside the existing opaque-origin read-only sandbox. Preview never edits the draft. Apply merges only status-layout.tsx through the normal undoable draft store and existing autosave.

**Files:** editor/lib/status-design-import.ts and tests own parsing/export/one-file merge; editor/components/status-design-import.tsx owns paste/upload/copy/candidate/apply; status-layout-preview.tsx exposes candidate readiness; status-preview-values component and helpers own typed temporary overrides; visualizations-panel.tsx integrates them only after its existing VN guard.

## Work

- [x] Add regression tests for complete variable/field/category export, fenced/raw TSX and JSON parsing, size/version/import errors, and exact one-file apply/stale-state behavior.
- [x] Implement copyable instructions with literal IDs, live value/path/range bindings, data-driven categories, encounter filtering, all supported formats, responsive/accessibility rules, scoped CSS, and return contract. No secrets or chat transcripts are exported.
- [x] Implement paste/file import into an isolated candidate, runtime/compile/asset feedback, explicit Apply and cancel, and current-world/read-only/stale-context guards. Candidate readiness cannot carry over across revisions.
- [x] Add typed, searchable temporary value overrides and reset; valid JSON only, preserve false/zero/empty strings; propagate only into VN Status preview and candidate preview.
- [x] Test desktop/mobile copy/import/error/cancel/apply/undo, data bindings, empty/deleted groups and populated previews; assert real saved card/game data unchanged during QA.
- [x] Run focused tests, typechecks/lint/build; perform reviewed idle-checked deployment and verify served desktop/mobile behavior.

## Review focus

Imported code never executes in the parent. Whole-world/config imports cannot replace unrelated content. Failed preview/cancel has no draft writes. Switching worlds/accounts, edits arriving during preview, invalid JSON and runtime failures must disable apply. Preview overrides never persist or affect chat/source/game state. Existing provider settings and active work remain untouched.

Implementation is serialized in the shared checkout. Read-only investigation and prepared files under /tmp are delegated; root integrates and verifies each change.

## Completion evidence

Deployed /assets/main-B7AWLZ8E.js after private backup and two clear idle checks. Live Studio importer/temporary values and main Status passed at 1440/390; saved card/session/messages unchanged. See output/status-preview-check/README.md and the live result files. App45/engine15 focused assertions pass, plus typechecks/builds and editor-code lint. Existing Chat lint diagnostics are unchanged.
