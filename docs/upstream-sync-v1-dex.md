# v1 Dex

This release brings the local Jelavu application to the public fork under its AtelierStories branding. It includes the local Studio, chat and VN changes together with the published fork's version comparison, request inspector, music playback and original-image storage. Installation databases, account data, private card exports and machine-specific browser captures stay on the installation that created them.

## Upstream selections

The upstream range is Yumina 0.0.82.0 (`f21f0e5`) through 0.0.85.0 (`f44419c5`). The latter is a bundled release. Three changes were selected for Dex.

| Change | Behavior in Dex |
| --- | --- |
| Lorebook keyword matching | Whole-word triggers handle multilingual names and mixed scripts. The matcher reuses compiled patterns across entries. |
| Legacy JSON variables | Old cards and saves that store arrays or objects as text recover those containers for state operations. Malformed strings and scalars keep their original values. |
| First-party game pages | Chat checks the upstream list of platform game paths before opening a card's embedded game. Local publication checks the same list. |

Dex keeps its own Studio, StoryHaven memory, VN presentation, image storage and self-hosted provider routing. The bundled upstream appearance, collaboration, media, hosted-account and provider changes are deferred. The upstream merge parent records the reviewed revision so the next selective sync can begin there.

The release was reconciled against the October deployment checkpoint (`b53851c`) to retain changes made independently in the local installation and on GitHub. For images, verified masters preserve the original bytes and explicit crop edits produce derivatives. GIFs bypass the static crop flow. Existing owner-scoped Studio references with a lossless WebP suffix remain readable.
