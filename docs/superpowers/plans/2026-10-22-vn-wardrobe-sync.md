# VN wardrobe and live catalog implementation plan

**Goal:** Keep VN character, wardrobe, and emotion lists current automatically, and use per-character wardrobe descriptions during story generation.

**Architecture:** The current `sprites.ts` literals remain the source of truth. Shared engine readers produce the editor/Studio inventory, successful Studio writes refresh the editor, and the story request gets the current wardrobe independently of recalled lore. Existing card content is preserved through narrow source upgrades and a backed-up database transaction.

**Constraints:** Seven types total; Normal remains available. Preserve existing assignments, custom code, lore, metadata, and unrelated interfaces. Apply to existing VN interfaces and maintained source; do not stage the dirty checkout or push its Git branch. Only read-only investigation is delegated.

- [x] Add data-only wardrobe readers/writers and a shared live inventory; verify persistence and removal behavior.
- [x] Add outfit editing to SpriteManager, the built-in VN tools, and agent guidance.
- [x] Refresh after applied Studio writes and infer runtime catalog options from current sprite maps.
- [x] Inject current wardrobe into story requests and resolve `{{sprite_wardrobe}}` without editing saved lore.
- [x] Regenerate template source, compile, and run focused checks.
- [x] Back up and update existing VN interfaces atomically; inspect preservation and deployed behavior.

## Delivery — 2026-10-22

- Refactored Sprites around a searchable character list, Add character, per-outfit clothing descriptions, expression slots and shared image importer. Backgrounds now has search, a collapsible add form, direct replacement/library controls and captured assignment targets.
- Shared importer integration coordinated through `2026-10-22-image-import-coordination.md`; account/world changes cancel caller uploads as well as import preparation.
- New source seeds Normal plus Uniform, Casual, Controlled_Battle, Battle_Holder and Battle_Cascade. Seven-type maximum remains; no existing labels or artwork were removed.
- Latest accepted branch markers, including compacted history/selected swipe content, determine current wardrobe; regeneration excludes the replaced response and future messages. Clothing context is budgeted and missing outfits do not borrow other descriptions. Stored lore/index hashes are unchanged.
- Engine tests: 15 passing. App sprite import tests: 7 passing. Server wardrobe/recall/tool tests: 27 passing in the combined run; the expanded tool file subsequently passed 14/14. Engine, app and server builds and app/server TypeScript checks passed.
- Browser user flows at 1440x900 and 390x844 passed with isolated APIs: character creation/search, Normal/Uniform description separation, batch import/review, library assignment, replacement/removal, failed upload preservation, save/reload, background defaults and opening/global isolation. No browser errors/provider requests/real fixture writes. Shared importer agent separately exercised real endpoint bytes, crop, paste, links and animation handling.
- Applied narrow transactional source propagation to 6 VN interfaces across 8 cards. Only `sprites.ts` changed per VN root; story/settings, art, NPC configuration, descriptions, metadata, locks and unrelated interfaces were checked unchanged. Maintained world export/UI/manifest updated. Fresh private backup: `/var/home/staygold/Documents/Codex/backups/yumina-wardrobe-20261022`.
- Combined preview deployed after confirming zero active work. Service health: status ok, DB ok, memory ready. Served/public build parity confirmed. No Git commit or remote Git push.

Review focus: dirty local drafts during server refresh; type deletion; case differences in character names; branch/rewind wardrobe state; configured memory recall; custom saved interface code.

Final follow-up (2026-10-22T09:20:35.770Z): rebuilt with coordinated Library drop fix; complete interaction flows now passed separately on desktop and mobile, followed by actual served importer/validation checks. Final evidence and testing boundaries are in docs/qa/vn-manager-2026-10-22/README.md.
