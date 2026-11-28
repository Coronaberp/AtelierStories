# Sprite types and custom emotions implementation plan

> **For agentic workers:** Use executing-plans for integration, with isolated UI
> implementation and read-only review under parallel-subagent-development.

**Goal:** Add configurable wardrobe types and emotions, a collection-based sprite
manager, and preserve every existing card while upgrading its VN runtime.

**Architecture:** Keep the existing `sprites` literal as the Normal wardrobe.
Add literal `spriteTypes` and `spriteConfig` exports alongside it. Share data-only
validation and writers between the editor and Studio. Extend existing speaker
markers with an optional wardrobe field and upgrade saved helpers narrowly.

**Tech stack:** TypeScript, React, existing themed components, Hono, PostgreSQL,
the current card version history, and the existing VN bundler.

**Spec:** ../specs/2026-10-21-sprite-types-and-custom-emotions-design.md

## Global constraints

- Only Normal type initially; at most 7 total types per card.
- Six built-in emotions; warning at 20 and cap at 30 total emotions per card.
- Custom wardrobe/emotion labels are scoped to one card.
- Old markers and asset assignments remain valid.
- Update every active/saved VN interface and preserve all authored custom state.
- Create `V1` checkpoints for all six current cards before implementation and
  `V1_System` checkpoints after migration. Retain previous version history.
- Existing checkout changes are the deployment baseline. Use private per-file
  snapshots and serialize integration; do not reset or bulk-commit that state.

## Review focus

- Custom emotion names that are legacy aliases must select custom art first.
- Bulk uploads must retain successful work when a later upload fails.
- A selected character/type cannot change midway through an assignment.
- Locked cards and saved inactive VN interfaces must be accounted for.
- Upgrades must preserve customized helper code and be idempotent.

## Task 1: Version checkpoints and inventory

Files: private backup directory; migration inventory outside version control.

- [x] Snapshot full world rows, pending drafts, UI presets, and existing history.
- [x] Insert forced named V1 entries with the native version material shape in a
  database transaction, preserving locks and prior versions.
- [x] Verify all six named snapshots match their baseline material.
- [x] Inventory differing sprite/parser/viewer implementations and source files.

## Task 2: Shared catalog and typed asset operations

Files: `packages/engine/src/world/vn-assets.ts`, new sprite catalog helper/tests,
`packages/engine/src/index.ts`, editor helper re-exports.

Interfaces:
- `VnSpriteConfig { types: Record<string,string>; emotions: Record<string,string> }`.
- `readVnSpriteConfig(source): VnSpriteConfig` and
  `writeVnSpriteConfig(source, config): string`.
- `readVnSpriteSets(source): Record<string,VnAssetMap>`; Normal is the legacy map.
- `assignVnSprite(source,name,type,emotion,assetRef): string` and corresponding
  removal; `vnSpriteRows(source): Array<VnAssetRow & { spriteType:string }>`.
- Catalog helpers add/rename/remove entries with shared caps and built-in guards.

- [x] Add failing behavior tests for defaults, caps, alias-like custom names,
  unrelated literal/code preservation, rename/removal, and card independence.
- [x] Implement safe literal readers/writers and typed operations.
- [x] Run focused engine tests and build its exported declarations.

## Task 3: Tag parsing, prompt contract, and runtime

Files: engine sprite expressions/presentation markup/speaker prompts;
`interfaces/vn/{sprites,passages,character-viewer,sprite-stage}.ts*`;
template sync and a narrowly scoped sprite-runtime upgrade helper.

Interfaces: optional fourth marker field `type`; passage field `spriteType`;
Normal defaults; exact custom emotion before legacy alias; fallback order in spec.

- [x] Add failing tests for old/new tags, NPC field preservation, custom aliases,
  structured segments, type-aware stage/viewer lookup and custom-root upgrades.
- [x] Implement compact dynamic prompt lists and preserve raw custom labels
  until card-aware sprite selection.
- [x] Update stage/viewer and generated runtime sources.
- [x] Implement idempotent helper upgrades with source-preservation assertions.
- [x] Run focused parser/runtime/upgrade tests and affected builds.

## Task 4: Sprite collection manager

Files: new editor `components/sprite-manager.tsx`, batch upload/helper files,
`sections/visual-novel.tsx`, English editor strings.

Consumes Task 2 helpers. Keep backgrounds and NPC management on their current
paths. Create the character/type emotion-slot manager for authored characters.

- [x] Build slot upload/replace/library/remove/preview controls and catalog
  management with counts, warnings and protected defaults.
- [x] Build multi-file drop/select review with filename suggestions, editable
  assignments, duplicate/replacement checks and retryable progress.
- [x] Test upload-target snapshots, partial failure and input validation using
  meaningful helper tests. Integrate into the existing VN sprite section.
- [x] Typecheck/build and check phone/desktop rendering.

## Task 5: Studio tooling and author guidance

Files: `packages/server/src/lib/studio-tools/{vn-asset-tools,tools,system-prompt}.ts`,
image-assignment paths, VN README/schema/examples and creator guidance.

- [x] Add typed list/edit operations plus catalog configuration actions.
- [x] Preserve type through generated-image target validation and assignment.
- [x] Teach tag syntax, discovery of card options, defaults, caps, and fallback.
- [x] Run focused Studio/assignment tests and server typecheck/build.

## Task 6: Live migration, version V1_System, and verification

Files: migration script with dry-run/apply modes and private rollback/report.

- [x] Build a per-card migration preview from fresh material and V1 baseline.
- [x] Compile every active/inactive migrated VN root and preserve all unrelated
  files and schema fields; patch custom cases individually.
- [x] Apply source deployment and source/bundle parity check.
- [x] Transactionally apply card patches with optimistic concurrency, preserve
  lock flags, and write V1_System entries for all six cards.
- [x] Verify all existing references/custom state and live saved-card runtime;
  check no-op second migration and phone/desktop manager behavior.
- [x] Obtain a fresh read-only code review, resolve functional findings, and
  report precise source, browser, and migration evidence.

## Execution rulings

- User approved the design and requested implementation. Continue through source,
  deployment, forced named snapshots, and all current-card migration.
- The live installation uses PostgreSQL and multi-user auth. Use its native
  version-history table material format under a local administrative transaction
  for the requested forced checkpoints, including locked cards; never toggle
  edit locks or remove existing history.
- Preserve the existing customized checkout in place with private file snapshots.
  Isolated delegated implementation writes only to its supplied workspace and is
  integrated serially. No additional dependency installation is needed.

## Delivery evidence

See [delivery report](2026-10-21-sprite-system-delivery.md) for native version,
card-preservation, build, runtime and browser evidence, plus known existing
background-test failures.
