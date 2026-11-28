# Sprite types and custom emotions

## Purpose and confirmed requirements

Upgrade the existing card sprite system and its management UI. A sprite type
represents a wardrobe or appearance variant, such as Casual Wear A, Casual Wear B,
Battle Wear, or PT. Emotion is a separate choice within a type.

- A new card starts with exactly one type, `normal` (Normal). Every additional
  wardrobe type is custom to that card and can be named, renamed, or removed.
  There are at most **7 types per card**, including `normal`. Do not seed Work,
  Battle Wear, PT, or Casual Wear as presets.
- Every card includes the existing six emotions: Angry, Sad, Shy, Normal, Smug,
  and Happy. Their stable IDs remain `angry`, `sad`, `shy`, `normal`, `smug`, and
  `happy`.
- Authors can add card-specific emotions. Show a warning at **20 emotions** and
  enforce a maximum of **30**, counting the six built-in emotions.
- Use the existing story tag mechanism to select both emotion and type.
- Update story-generation prompts, Studio agent instructions/tools, and VN
  authoring guidance to teach the extended tags and card-specific vocabularies.
- Make uploading and managing a character's sprite sets more intuitive.
- Update **every existing VN card** after updating the source, preserving all
  custom content, configuration, source, and asset assignments.
- Force a named `V1` snapshot of every current card through the existing version
  history before implementation. Save the completed state as `V1_System`.

## Proposed editor behavior

The sprite manager opens with a character picker, including characters that do
not yet have uploaded sprites. Selecting a character opens that character's
sprite collection. A type picker selects Normal, Casual Wear A, Battle Wear,
or another type defined on this card.

Below it, show an image grid with one slot per configured emotion. Each slot has
an emotion label and either its sprite preview or an explicit empty state.
Upload, choose an existing asset, replace, preview, and remove are available
directly on that slot. The selected character and type stay selected while
managing multiple images. Missing slots remain visible rather than disappearing.

A separate Manage types and emotions control edits the card-wide vocabulary.
The default type and six built-in emotions remain available. Custom entries can
be added, renamed, and removed; show their usage before removing assignments.
Renaming a custom entry updates its assignments together. A removal removes
assignments, while the image remains in the asset library. Show emotion and type
counts and explain both caps before an author reaches them.

Support selecting or dropping multiple image files into the current collection.
An import review shows previews and editable emotion assignments, using filenames
as suggestions. Authors explicitly resolve unknown names, duplicates, and
replacement collisions before upload. Bulk selection does not require opening
the crop dialog for every image; individual slot uploads retain the existing crop
tool. Upload failures retain the remaining queue and successful assignments.

Use the current themed controls and responsive layout. Keyboard users can reach
the same actions. Mobile users can change character/type and manage slots without
horizontal page scrolling.

## Story tags and prompt size

Keep the existing syntax and append an optional type:

```text
[SPEAKER:Miveth:happy]                   # existing normal-type sprite
[SPEAKER:Miveth:happy:casual-wear-a]
[SPEAKER:Miveth:angry:battle-wear]
```

The existing `[Name:Name:emotion]` alias remains supported. Labels can contain
spaces and capitalization in the UI; tags use stable normalized IDs. Omitting the
type means `normal`, preserving old saved dialogue. Existing NPC gender/identity
fields keep their meaning and do not become wardrobe types. Structured segments
can also specify a sprite type.

The model receives two compact lists of permitted IDs and one format example.
Do not enumerate all type/emotion combinations or add a separate classification
call. Replace the existing fixed-six instruction with the card's actual options.
Keep a compact turn reminder through the existing prompt assembly.

Update the Studio agent's system instructions, asset tool schemas/help, image
assignment guidance, and the VN creator documentation together. Teach discovery
of the card's configured labels before assigning art or editing story tags.
Examples must show custom wardrobe types without implying those examples are
preinstalled defaults, and must distinguish wardrobe metadata from NPC identity.

A local tokenizer comparison using cl100k_base measured 94 tokens for the current
six-emotion instruction and 134 tokens for an illustrative compact instruction
with seven types and thirty emotions. This is an estimate for that block, not a
measurement of the full active card prompt or a provider quality evaluation.

## Rendering and compatibility

Resolve the exact configured emotion before considering legacy aliases, so a
custom emotion such as Embarrassed or Curious is not rewritten into a built-in
emotion. Keep normalization consistent across server parsing, saved-card parsing,
structured segments, stage rendering, and the character viewer.

Select art in this order: requested type and emotion; requested type and Normal;
Normal type and requested emotion; Normal type and Normal emotion. Existing
string shortcuts and character/emotion maps remain valid Normal-type sets.
Preserve NPC pools/defaults and existing persona sprite fallback behavior.
The character viewer offers the configured types and available emotion images.

Card data and asset edits must use shared data-only helpers and shared cap
validation in the editor and Studio agent. Directly authored executable asset
maps are never evaluated to extract data. Studio asset and image-generation
assignment paths must address a type plus an emotion and preserve other sets.

Implementation format is the builder's choice. Favor compatibility with the
existing sprite literal map, portable card files, and narrowly scoped changes.
Every settings write must preserve unrelated card code. Legacy out-of-limit data
is preserved and clearly reported; adding data cannot worsen an existing limit
violation, and authors can remove entries until it is compliant.

## Existing-card rollout

1. Inventory all current VN cards in the running installation, including saved
   custom VN interfaces and card-held interface variants; identify each relevant
   sprite loader, parser, viewer, and existing custom modification. Include
   maintained on-disk VN card source/export files.
2. Create private full-card backups and file snapshots before any live write.
   Also create the explicitly requested named `V1` history entry for every card,
   even when its draft has no pending changes. Preserve existing history and lock
   flags. After migration, create named `V1_System` history entries.
3. Build and verify the source change, including old tags, custom emotions,
   wardrobe selection, limits, uploads, and upgrade behavior.
4. Produce a migration preview per card. Use narrow patches for recognized
   helpers and individually reviewed compatibility patches for custom helpers.
   Preserve each card's custom UI, layouts, rules, greetings, lore, variables,
   backgrounds, NPC pools, character content, and image assignments.
5. Apply updates with optimistic concurrency checks and a rollback record.
   Change only the sprite feature's files/configuration and required compilation
   metadata. Do not save an entire stock VN interface over an authored card.
6. Compare before and after: all unrelated schema fields and files match, all
   pre-existing assets remain assigned, and every inventory item is accounted for.
   Verify compilation and rendered behavior for the migrated variants.
7. Report source/build checks, browser checks, live-card migration counts, and
   any remaining incompatibility separately. A silently skipped card does not
   satisfy the request to update all current VN cards.

## Established product patterns

| Product | Relevant UX and data pattern | Implication here |
| --- | --- | --- |
| SillyTavern | Its expression grid supports per-slot uploads, custom expression names, fallback selection, and sprite-pack import. Its docs explain that filename-based import requires correctly named files. | Use visible emotion slots and an import review so assignments can be corrected before upload. |
| Ren'Py | Image attributes distinguish outfit choices from expression choices, with defaults and runtime selection. Layered images can combine art pieces. | Keep wardrobe type and emotion as independent labels; retain authored full-image sprites for this feature. |
| Current AtelierStories checkout | A flat character/expression map, one-file upload form, fixed six-emotion prompt and normalizer, and separate NPC pools. | Retain existing data while extending selection and replacing the disconnected upload form with character/type collections. |

Sources: [SillyTavern Character Expressions](https://docs.sillytavern.app/extensions/expression-images/)
and [Ren'Py Layered Images](https://www.renpy.org/doc/html/layeredimage.html).
The documentation establishes the relevant upload/selection patterns; pricing
and business models are outside this implementation decision and were not
researched. The UI follows AtelierStories’ existing editing/authentication model.

The recommended approach is a character/type emotion grid with batch review.
A viable smaller alternative is adding type and emotion fields to the existing
upload form, but that leaves bulk management and missing-image visibility weak.
The grid needs more UI work and gives authors a much clearer view of each set.

Long-context guidance supports keeping this contract compact and placed clearly:
[OpenAI GPT-4.1 prompting guide](https://developers.openai.com/cookbook/examples/gpt4-1_prompting_guide).

## Verification expectations

Use focused behavior tests for limit enforcement, legacy map preservation,
custom emotion precedence over aliases, tags and structured segments, fallback
order, per-card isolation, and idempotent upgrades of customized cards. Exercise
multi-file uploads, replacement collisions, interrupted uploads, and read-only
editing. Build affected packages and check the manager at phone and desktop
widths. Verify the live source/bundle parity after deployment and compare every
migrated card with its backup. Avoid paid model/image calls during verification.
