# December 6 upstream sync

AtelierStories reviewed the three bundled Yumina releases from `f44419c5` (v0.0.85.0) through `2fe32cb6` (v0.0.88.0). This update selects the following engine functionality alongside the local Studio, chat and session changes.

| Selection | What it enables |
| --- | --- |
| Embedded session runtime | A host can start a session with an authored opening, prepare a prompt, call its own model and finish the turn. The adapter uses the fork’s parser and story-memory token budget. |
| Game turns and recaps | A game can declare allowed actions, check returned parameters and limits, record the outcome, and carry older conversation forward in a character recap. The host owns storage and model calls. |
| Token estimates | Inkling uses the CJK-aware budgeting path. Hosts can import the tokenizer module before creating a UTF-8 encoder. |

The imported runtime, game and supporting memory sources come from the upstream engine under Apache 2.0. Its license and notice are in `packages/engine/third-party/yumina-engine/`. AtelierStories adapted the runtime parser call and exposes these APIs through the existing package entry point.

The separate single-file runtime distribution, hosted SDK and gateway, and multi-AI room orchestration are outside this selection. Existing AtelierStories sessions continue to use the fork’s server persistence and StoryHaven memory.

## December 7 ADE promotion

The ADE release also picks the build-refresh change from `2fe32cb6`. Chat, the editor and Studio report active work when their stores load. The update checker can still defer a reload while a reply is streaming or an edit is unsaved, without importing all three stores on page load.
