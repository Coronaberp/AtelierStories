# Status builder implementation plan

**Goal:** Replace the source editor in Visualizations with a drag-and-drop status builder, retaining the original field, color, display, category and range controls. The agent can create custom layouts behind the scenes.

**Architecture:** Structured status configuration remains the source for visual controls. Existing authored layout code is retained and previewed in the sandbox. Agent requests go through the existing Studio chat lifecycle after saving, never through a second agent client.

**Design:** Use the existing dark brown surfaces, gold primary, Inter editor typography and serif player preview. Place the variable palette and category canvas beside the real right-sheet preview. Click a field for its original controls; handles reorder or move fields between categories. Keep plain click alternatives for every drag action. No source editor or code snippets in this flow.

**Constraints:** Preserve field IDs, bindings, ranges, styles, authored files and gameplay. Status replaces the right menu sheet; Back returns to menu. Apply the builder to base and saved cards through the shared editor, without overwriting their layouts.

**Accepted refinements:** Main navigation is UI options, with Layouts, Visualizations and Advanced. Layouts chooses default VN/Classic interfaces; all manual source editing and bindings live in Advanced. Studio panel choices match the current editor. Studio history and streaming responses render Markdown tables and formatting. Player categories stay on one compact, horizontally scrollable row without wrapping. New relationship fields default to one meter of ten pips: absolute magnitude fills it, negative fills black, positive fills the configured color, zero fills none. Agent guidance uses the same defaults and can customize the hidden layout.

**Scroll polish:** Hide scrollbar tracks throughout the app and sandbox while preserving scrolling. Blur overflowed category edges: right at the start, both in the middle, left at the end, neither when all labels fit.

- [x] Add tests and pure drag/drop helpers for ordering, category transfers, variable insertion, invalid drops and authored metadata preservation.
- [x] Replace the layout textarea with a draggable palette/canvas, retain the original property controls and actual sandbox preview.
- [x] Hand off natural-language requests to the adopted Studio conversation, with save/list-load guards; hide status source in tool previews and comparisons.
- [x] Build, restart the local preview and verify mouse, keyboard, touch, save/reload, custom layout preservation, right-sheet navigation and agent dispatch without provider charges.

**Verification:** Final served build checked at 1440×900, 390×844, 320×640, 844×390 and 1280×576. Preview, fresh VN defaults, categories, scroll-edge states, source visibility, mouse/keyboard/touch rearrangement, original controls, save/reload, mobile panel migration, single agent dispatch, persisted response and Markdown table passed with no page exceptions and no provider requests. Engine migration/prompt tests, focused app tests, server tool tests, targeted ESLint, server typecheck and application/server builds passed. Both saved cards retain their authored layouts/configurations and valid compiled caches. Mobile and desktop player screenshots were visually inspected after the final build.
