# VN Variants Implementation Plan

> Execute the approved design in this chat. Isolated agent workspaces hold independent patches; integrate into the shared checkout serially.

**Goal:** Custom outfit types without the seven-type cap, optional variants and per-outfit expression inventories, accurate current clothing, and safe upgrades of existing VN cards.

**Architecture:** Keep existing sprites, spriteTypes and spriteConfig data intact. Add literal maps for variant labels, images, descriptions and chapter-opening defaults. Resolve current wardrobe independently from expression selection and enforce fallback within the selected outfit.

**Tech stack:** TypeScript, React, existing engine literal readers, Vitest and browser QA. No Python.

**Approved design:** User's “implement it” follows the DS V4.1 feasibility report at /var/home/staygold/Documents/Codex/qa/vn-catalog-dsv41-2026-10-22/README.md.

## Contract

- spriteVariants[type][variantId] = label.
- spriteVariantSprites[type][variantId][character] = image reference or expression map.
- spriteVariantWardrobeDescriptions[character][type][variantId] = current clothing description.
- spriteChapterDefaults[greetingEntryId][character] = {type, variant?}. Chapter editor applies a preset to its linked openings; chapter choice is already fixed at the opening.
- Empty variant ID is the base outfit; a variant named normal is distinct.
- Named markers accept [SPEAKER:Name:emotion:type:variant]. NPC gender/stable identity fields keep their existing meaning.
- An omitted outfit retains the current one; an explicit type without variant selects its base. Default image or first available expression fallback stays in the exact outfit. No art means no substituted costume.
- Existing assign/remove/description helpers accept an optional trailing spriteVariant argument. Existing row.variant continues to mean expression; new spriteVariant identifies an outfit variation.
- Type counts are uncapped. Keep the existing 20-expression warning and 30-expression vocabulary limit; characters need not use all vocabulary entries.

## Tasks

- [x] Core: add failing preservation, inventory, variant isolation and uncapped type tests; implement literal readers/writers and validation.
- [x] UI: character → type → optional variant; assigned images and optional expressions; current clothing; chapter-opening outfit defaults; preserve import/account/world/source guards.
- [x] Runtime: marker/structured metadata, accepted-branch outfit persistence, current-cursor rendering, same-outfit fallbacks, variant descriptions and scoped model inventories.
- [x] Studio: built-in catalog/assignment/description tools and image targets support variants without source editing.
- [x] Upgrade: capture the current shipped runtime before edits; support legacy/current exact fragments; preserve authored literals and custom code; compile source and saved roots.
- [x] Verification: focused suites, typechecks/builds, desktop/mobile user flows, configured DS V4.1 story checks.
- [x] Deployment: fresh private backup, idle check, transactional revision guards, narrow existing-card/source propagation, coordinated restart and live served checks.
- [x] Record final evidence and coordination status, distinguishing implemented, tested and live results.

## Review focus

Sparse or absent art; same expression in multiple variants; changing targets/accounts during import; chapter opening/accepted swipe/cursor rewinds; unknown custom helper code and unrelated card content. Preserve every existing assignment, wardrobe description, NPC setting, lore entry, metadata and custom UI outside verified feature edits.

## Coordination

Root owns core helpers, tools, integration, migration and deployment. Runtime and UI agents edit separate /tmp workspaces only. The checkout is dirty from existing user work: no reset, broad staging, Git push or template-wide replacement. No service restart while Studio/generation/story work is running.

## Final result — 2026-10-22

Implemented, propagated and live. Six saved VN interfaces plus the maintained export upgraded narrowly with private backups and preservation/compilation checks. Post-deployment preview requires zero changes. Idle-checked restart completed at 2026-10-22T12:55:18.787Z; live root/deep-link/JS match final build. Final 1440/390 editor+gameplay flows passed 32 checks each. Real saved-card sprite/catalog/chapter controls, importer and both editor/Studio Status previews passed non-saving live checks. Four DS V4.1 implementation samples and their limitations remain recorded. No important issue found in independent core/runtime/Studio review.

Full evidence and honest test boundaries: `/var/home/staygold/Documents/Codex/qa/vn-variants-2026-10-22/README.md`.
