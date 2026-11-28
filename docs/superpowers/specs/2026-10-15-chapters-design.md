# Chapters

Chapters organize starting eras and alternate histories in one universe. They behave like greeting presets, grouped under the shared Routes picker in Chat and VN. Both route and chapter selection are available only before leaving the greeting. There is no player-accessible in-play chapter navigation.

Native chapter definitions retain stable IDs, name, description, timeline/date labels and linked greeting IDs. A greeting belongs to at most one enabled chapter. Several greetings may start the same chapter; shared dates or timeline labels do not imply automatic progression.

Lorebook chapterIds isolate that starting chapter's history and character versions while respecting enabled=false. Unlinked lorebooks keep their existing activation and Core stays shared. Choosing an opening applies its initialVariables and infers engine-owned activeChapterId. Preserve authored prose, character roles, custom UI, assets and saves.

The editor manages chapter identity, greeting links and lorebook links using themed controls. Legacy transition fields remain stored for compatibility but are not exposed in the editor or through gameplay navigation. The old transition endpoint rejects writes. Little Idot receives the same starting-only instructions and write_chapter tool contract.

CODE is migrated only at the creator's request using its two existing authored openings and books. The migration adds chapter definitions and book links only, with an exact-schema backup and optimistic revision guard.
