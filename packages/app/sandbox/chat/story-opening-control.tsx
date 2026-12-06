import { BookOpenText } from "lucide-react";
import { useYumina } from "../sandbox-context";
import { canSelectStoryOpening } from "../../src/lib/can-select-story-opening";
import { makeChatT } from "./i18n";

/** Built into Chat so saved cards inherit the starting picker without TSX edits. */
export function StoryOpeningControl() {
  const api = useYumina();
  const available = canSelectStoryOpening({
    session: api.sessionId ? { personaSelectable: api.personaSelectable } : null,
    messages: api.messages,
    readOnly: api.readOnly,
    isStreaming: api.isStreaming,
    hasEarlierMessages: api.hasEarlierMessages,
  });
  if (!available) return null;
  const t = makeChatT(api.language);
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => api.openStoryRoutes()}>
      <BookOpenText size={18} className="text-primary" aria-hidden="true" />
      {t("chooseOpening")}
    </button>
  );
}
