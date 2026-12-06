import { renderChatChoiceInline } from "../../src/lib/chat-markdown";
import { displayPersonaText } from "../../src/lib/persona-profile";

// Older choices may arrive as plain action summaries without roleplay markup.
function formatPlayerChoice(choice: string) {
  if (/[*_`~\\<>［「『“"«[]/u.test(choice)) return choice;
  const speech = /[?？]$/u.test(choice.trim());
  return speech ? `"${choice}"` : `*${choice}*`;
}

export function ClassicChoiceRow({ label, showHeading = false, choices, playerName, onChoose }: {
  label: string;
  showHeading?: boolean;
  choices: readonly string[];
  playerName?: string;
  onChoose?: (choice: string) => void;
}) {
  return (
    <section aria-label={label} className="play-choice-row mb-2 flex flex-wrap items-center gap-1.5">
      {showHeading && (
        <h3 className="classic-options-heading flex w-full items-center text-sm font-semibold text-foreground">{label}</h3>
      )}
      {choices.map((choice, i) => {
        const text = displayPersonaText(formatPlayerChoice(choice), playerName);
        return (
          <button
            key={i}
            type="button"
            disabled={!onChoose}
            onClick={() => onChoose?.(text)}
            className="play-choice-chip min-w-0 flex-1 whitespace-normal text-left rounded-full border border-border/50 bg-accent px-3 py-1.5 text-xs font-medium text-foreground/80 transition-colors hover:border-primary/30 hover:bg-primary/10 hover:text-primary disabled:pointer-events-none"
          >
            <span dangerouslySetInnerHTML={{ __html: renderChatChoiceInline(text) }} />
          </button>
        );
      })}
    </section>
  );
}
