import { useEffect } from "react";
import { BookOpenText, Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useChatStore } from "@/stores/chat";
import { useUiStore } from "@/stores/ui";
import { canSelectStoryOpening } from "@/lib/can-select-story-opening";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ModalHeader } from "@/components/ui/modal-surface";

type Props = {
  greetings: { id: string; name: string }[];
  chapters: { id: string; name: string; timeline: string; date: string; greetingIds: string[]; enabled?: boolean }[];
};

export function StoryNavigation({ chapters, greetings }: Props) {
  const { t } = useTranslation(["chat", "common"]);
  const session = useChatStore(s => s.session);
  const messages = useChatStore(s => s.messages);
  const isStreaming = useChatStore(s => s.isStreaming);
  const hasEarlierMessages = useChatStore(s => s.hasEarlierMessages);
  const readOnly = useChatStore(s => s.readOnly);
  const open = useUiStore(s => s.storyRoutesOpen);
  const close = useUiStore(s => s.closeStoryRoutes);
  const available = canSelectStoryOpening({ session, messages, isStreaming, hasEarlierMessages, readOnly });
  const opening = messages.find(message => message.role !== "system");
  const openings = (opening?.swipes ?? []).map((swipe, index) => {
    const savedId = swipe.stateSnapshot?.activeGreetingId;
    const greeting = typeof savedId === "string" ? greetings.find(greeting => greeting.id === savedId) : greetings[index];
    return { index, id: greeting?.id, name: greeting?.name || t("openingPicker.number", { number: index + 1 }) };
  });
  const groups = chapters.filter(chapter => chapter.enabled !== false).map(chapter => ({
    ...chapter, openings: openings.filter(item => item.id && chapter.greetingIds.includes(item.id)),
  })).filter(chapter => chapter.openings.length);
  const grouped = new Set(groups.flatMap(chapter => chapter.openings.map(item => item.index)));
  const other = openings.filter(item => !grouped.has(item.index));
  useEffect(() => { if (!available) close(); }, [available, close]);
  useEffect(() => () => close(), [session?.id, close]);
  function select(index: number) {
    if (!canSelectStoryOpening(useChatStore.getState())) return;
    useChatStore.getState().switchGreeting(index);
    close();
  }
  if (!available) return null;
  function renderOpening(item: typeof openings[number]) {
    const selected = item.index === (opening?.activeSwipeIndex ?? 0);
    return (
      <button key={item.index} type="button" aria-pressed={selected} onClick={() => select(item.index)}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-sm hover:bg-accent aria-pressed:bg-primary/10 aria-pressed:text-primary">
        <span className="min-w-0 break-words">{item.name}</span>
        {selected && <Check size={16} className="shrink-0" aria-hidden="true" />}
      </button>
    );
  }

  return (
    <Dialog open={open} onOpenChange={value => { if (!value) close(); }}>
      <DialogContent data-modal-tool="" data-vn-dialog-surface="structured" showClose={false}
        className="flex flex-col gap-0 overflow-hidden p-0">
        <ModalHeader asChild>
          <header data-vn-dialog-header="" className="flex items-center gap-3">
            <BookOpenText size={24} className="shrink-0 text-primary" aria-hidden="true" />
            <DialogTitle className="min-w-0 flex-1 break-words">{t("openingPicker.title")}</DialogTitle>
            <DialogClose asChild>
              <button type="button" data-vn-dialog-close="" aria-label={t("common:action.close")} className="rounded-lg hover:bg-accent">
                <X aria-hidden="true" />
              </button>
            </DialogClose>
          </header>
        </ModalHeader>
        <div data-vn-dialog-body="" className="min-h-0 min-w-0 space-y-3 overflow-y-auto overscroll-contain px-[18px] py-3">
          <DialogDescription>{t("openingPicker.description")}</DialogDescription>
          {groups.map(chapter => (
            <section key={chapter.id} aria-label={chapter.name} className="space-y-1">
              <h3 className="px-3 text-sm font-semibold">{chapter.name}</h3>
              {(chapter.timeline || chapter.date) && <p className="px-3 text-xs text-muted-foreground">{[chapter.timeline, chapter.date].filter(Boolean).join(" · ")}</p>}
              {chapter.openings.map(renderOpening)}
            </section>
          ))}
          {other.length > 0 && <div className="space-y-1">
            {groups.length > 0 && <h3 className="px-3 text-sm font-semibold">{t("openingPicker.other")}</h3>}
            {other.map(renderOpening)}
          </div>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
