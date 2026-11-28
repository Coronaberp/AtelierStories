# VN runtime corrections

Goal: retain the requested VN layout while connecting real choices, emotion sprites, narration/dialogue passages, completed-reply loading and visible failures. Use `vn` for interface and script filenames and the component name. Preserve existing story content, variables, character portraits and saved traces.

The author already specifies `[SPEAKER:name:emotion]` and `[SCENE:id]`. Preserve those markers; remove the conflicting generic chat speaker instruction for worlds with an authored VN protocol. Add supported `[CHOICES:["option", "option"]]` output and structured JSON `choices` handling. Options must survive real send, regeneration, continuation and reload rather than exist only in mocked UI state.

1. Rename interface/scripts/test to `vn`; maintain legacy reading preference storage during migration.
2. Add tests that fail for real choice parsing/persistence and conflicting speaker prompt. Connect the engine parser and all message done payloads; retain raw marker metadata and choices in saved swipes. Restore pending choices on session reload.
3. Add VN passage parsing tests for inline emotion tags, mixed quoted speech/actions and JSON segment emotions. Keep speaker/emotion metadata; separate speech from narration; render narrated actions italic. Add `sprites.ts` mapping character names and emotions to uploaded `@asset:` refs; render configured sprites through the existing resolver with a normal fallback.
4. Hide all live text/reasoning/scene updates in this VN. Show a loading animation while preserving the last complete scene; reveal the finished response at its first passage. Show errors visibly and permit existing recovery controls.
5. Verify with the real server route and a mocked provider (isolated test DB), real sandbox rendering and desktop/phone browser checks. Apply the compiled root to the owned card and rebuild/restart the preview for host/parser changes. Record any gap explicitly; keep paid providers intercepted during QA.
6. Keep exactly one `...` option below model-provided choices. It opens a themed textarea modal with Send/Cancel, backdrop and Escape dismissal. Dismissal sends nothing and preserves the choices; custom submission sends only the entered response through the ordinary message API.

Investigation and reviews run in parallel; root serializes edits in the shared dirty checkout.
