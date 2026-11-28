# Character showcase CSS

Add Character showcase under Presentation between UI options and Audio. Creators can edit shared CSS and individual-character overrides, preview the existing sprite/stats/summary viewer, and save through normal card saving. Styles apply only to the character viewer; existing spoiler boundaries, interactions and authored assets remain intact.

Store data in a literal `characterShowcase` export in `character-showcase.ts` within the root files. Use shared engine helpers for data-only reading, target validation and writing. Add the style connection to the current viewer using a targeted upgrade, preserving authored code. The preview uses the same saved viewer in a read-only sandbox with sample summary data and public starting stats, and never requests AI.

The Studio agent receives a dedicated `write_character_showcase_css` tool, file-reading guidance, and front-ui instructions. The existing proposal/application pipeline handles the write and preserves other overrides.

Validate config round trips, target validation, narrow upgrades, agent conversion/application and existing viewer behavior; build engine/app/server, verify desktop/mobile editor/save/reload, preview isolation, per-character styling and live viewer persistence. Apply only the support files to the current saved world, leaving its chosen design unchanged.
