# Image import implementation plan

**Goal:** Import images from files, public image links, or clipboard, with freeform cropping for stills and preserved GIF/WebP animation.

**Architecture:** A shared source dialog prepares files through an authenticated, bounded raster-validation endpoint, then offers the existing freeform cropper. It hands the results to existing asset upload/review flows. Public links use the existing DNS-pinned transport with private addresses and redirects denied.

**Constraints:** Never interpret clipboard HTML, interpolate URLs into HTML, or trust extensions/MIME alone. Enforce byte, pixel, time, concurrency and request limits. Keep existing unsaved work and running Studio tasks intact.

- [x] Add failing security/format tests, then bounded validation and remote download helpers.
- [x] Add authenticated source endpoint and verify unsafe input and unauthorized access.
- [x] Add shared files/link/paste dialog, freeform still crop and animation bypass.
- [x] Connect sprite batch/single imports, asset picker and library uploads; preserve stale-target/account guards. VN chat integrated Background/NPC actions.
- [x] Run focused tests, desktop/mobile browser checks, typechecks/lint, and review security boundaries.
- [x] Verify served app/endpoint after VN chat performs the coordinated combined deployment.

Verified: 4 server and 5 app focused test files pass. Isolated real browser passed at 1440px and 390px: paste, arbitrary aspect crop (400x600 to 260x270), GIF/animated-WebP bypass, public GitHub PNG link, and rejection of script/private/HTML links. GIF/WebP delays and loop count remain intact. App/server typechecks and focused app lint pass.

Final verification: Library loose-file drops now share the picker preparation path (16 focused frontend tests pass). VN chat completed coordinated deployment and ran `output/image-import-check/live-check.mts` successfully against the real authenticated endpoint and served Library UI at 1440/390. Importer chat independently confirmed live entry `/assets/main-DH2ugyVr.js` matches app dist, root/health return 200 and unauthenticated import returns 401. Evidence: `docs/qa/vn-manager-2026-10-22/live-import-results.json` and `live-import/`. No asset/card writes from importer checks; temporary QA login removed. Isolated importer servers stopped.
