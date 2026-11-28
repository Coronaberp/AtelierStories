# Sprite system delivery — 2026-10-21

## Card preservation and native versions

All six original cards retain their IDs, names, ownership, lock flags, story
entries, custom instructions, variables, behaviors, settings and existing image
assignments. Authored content outside the VN helper roots is unchanged.

Each card now has two native version-history entries:

- `V1`: exact original card schema and name from the pre-update backup.
- `V1_System`: exact current card schema and name after the update.

Four active VN interfaces and one saved inactive VN interface were upgraded.
The chat-only CODE card received both checkpoints with its content unchanged.
The chat Magic Academy card keeps its active classic interface unchanged and
receives the sprite upgrade in its saved VN interface.

The migration patches recognized fragments in `sprites.ts`, `expressions.ts`,
`passages.ts`, `character-viewer.tsx`, and existing `presentation-markup.ts` files.
It does not replace whole card templates. Other source files are byte-identical;
custom helper additions, including COPY's pinned-player behavior, are retained.
The updated helper sources were compiled for each saved interface. Default tag
guidance is supplied by the engine; authored card instructions were not rewritten.

A fresh comparison against the original backup verified all six cards, all five
VN roots, both named checkpoints, old history, pending drafts and saved UI
presets. A second migration preview reports `noOp: true` for every card.

Private backup and detailed reports:
`/var/home/staygold/jelavu/.yumina-deploy-backups/sprite-system-2026-10-21/`.
The final comparison is `migration/preservation-verified.json`.

## Available features

- Studio → Sprites → Characters: choose a character and wardrobe, then manage
  individual emotion image slots with upload, crop, library, replace, remove and
  preview controls.
- Import several images or drop files into the manager. Review filename-based
  emotion suggestions, resolve collisions and confirm replacements before upload.
  Successful assignments survive later failures, and registered assets can be
  retried without uploading them again.
- Normal is the only default wardrobe. Each card can have seven total wardrobes.
- Angry, Sad, Shy, Normal, Smug and Happy are the protected built-in emotions.
  Custom emotions are per card; the manager warns at 20 total and caps at 30.
- New tags: `[SPEAKER:Name:emotion:type]`. The type can be omitted for Normal.
  Old tags and NPC gender/identity tags keep working. Configured custom emotions
  take priority over legacy aliases.
- Studio asset and image-generation tools accept wardrobe targets and can inspect
  or edit a card's catalog. Default prompts and author guidance describe the new
  tag format using compact lists of configured IDs.

The maintained on-disk Magic Academy world export was upgraded against its own
authored source rather than replacing it with a different live card.

## Verification

| Check | Result |
| --- | --- |
| Engine suite | 70 files, 1,426 tests passed |
| Focused app sprite/runtime/import checks | 37 passed |
| Focused Studio asset/target checks | 17 passed; one existing background-template failure below |
| Engine, server and app builds | Passed |
| Server and app typechecks | Passed |
| Saved VN runtime probes | All five passed for custom wardrobe/emotion, old tags and NPC identity |
| Desktop 1440px and phone 390px browser checks | Catalog add, type switching and batch assignment review passed; no page errors or horizontal overflow |
| Live deployment | Service active; health HTTP 200 with DB and memory ready |
| Served artifact parity | App build, server public index and live response match |
| Temporary browser sessions | Removed |

Browser checks changed only unsaved drafts and blocked application write
requests. They did not upload images to storage or call a model. Upload retry,
partial failure and stale-target behavior were exercised by focused helper tests.

Two pre-existing background checks remain failing: the Studio packaged
`VN_BACKGROUND_TEMPLATE` differs from `interfaces/vn/scenes.ts`, and an older app
asset test evaluates the imported background module with `new Function`.
Neither failure is in the new sprite tests. The broad app/server suites were
not run; the engine suite and the focused checks above were run.

During browser verification, a tool error printed an existing login-session
token. That session was immediately revoked; subsequent checks used temporary
sessions that were deleted afterward. The affected user may need to sign in
again. No token is included in this report.

## Repeatable read-only checks

Run from the repository root:

```bash
pnpm --filter @yumina/app exec tsx ../../scripts/check-sprite-card-preservation.mts --backup-dir=/var/home/staygold/jelavu/.yumina-deploy-backups/sprite-system-2026-10-21
pnpm --filter @yumina/app exec tsx ../../scripts/check-saved-sprite-system.mts
pnpm --filter @yumina/app exec tsx ../../scripts/update-vn-sprite-system.mts --backup-dir=/var/home/staygold/jelavu/.yumina-deploy-backups/sprite-system-2026-10-21
node scripts/check-sprite-manager.cjs
```

The preservation check compares the original baseline to current stored cards;
it is intended for this delivery checkpoint, before subsequent authored edits.
The browser check creates and deletes a temporary auth session but saves no
application content. The migration command above defaults to preview mode.

## Locked-card browsing follow-up

Fixed the shared lock wrapper treating character and wardrobe selectors as
editable fields. Those selectors now explicitly change only the local view.
Background collection browsing uses the same exception. Sprite and background
mutations also check the card's lock flag directly.

Rebuilt and deployed the app. Targeted ESLint passed. On a real locked Magic
Academy card, desktop (1440px) and phone (390px) inspection confirmed character
selection, wardrobe menus, keyboard navigation and sprite previews work while
upload, replace, remove and catalog editing remain disabled. There were no page
errors, horizontal overflow or application write requests. The stored card schema
and lock flag matched their values before inspection. Temporary inspection
sessions were removed. Served HTML matches the build and health returned HTTP 200.

Source backups, screenshots and the inspection result are in
`/var/home/staygold/jelavu/.yumina-deploy-backups/sprite-locked-browse-2026-10-21/`.
