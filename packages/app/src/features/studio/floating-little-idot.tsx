import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useStudioStore } from "@/stores/studio";
import { useEditorStore } from "@/stores/editor";
import { LittleIdotChat } from "./panels/ai-chat-panel";
import { usePlaytestDirect } from "./panels/direct-playtest";
import "./floating-little-idot.css";

export function FloatingLittleIdot({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [started, setStarted] = useState(open);
  const button = useRef<HTMLButtonElement>(null);
  const active = useStudioStore((s) => s.isAgentWorking);
  const selected = useStudioStore((s) => s.selectedElementId);
  const selectedType = useStudioStore((s) => s.selectedElementType);
  const world = useEditorStore((s) => s.worldDraft);
  const direct = usePlaytestDirect((s) => s.request);
  const context = direct
    ? "Playtest passage"
    : selected
      ? (selectedType === "persona"
          ? (world.personaPresets ?? [])
          : [
              ...world.entries,
              ...world.variables,
              ...(world.reactions ?? []),
              ...(world.chapters ?? []),
              ...(world.routes ?? []),
              ...(world.endings ?? []),
            ]
        ).find((item) => item.id === selected)?.name
      : undefined;
  useEffect(() => {
    if (!open) return;
    setStarted(true);
    const frame = requestAnimationFrame(() =>
      window.dispatchEvent(new Event("studio:open-composer")),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);
  function close() {
    onOpenChange(false);
    requestAnimationFrame(() => button.current?.focus());
  }
  return (
    <div
      className="idot-widget"
      onKeyDown={(e) => {
        if (
          open &&
          e.key === "Escape" &&
          !e.nativeEvent.isComposing &&
          !e.defaultPrevented &&
          !document.querySelector(
            '[data-state="open"][role="dialog"],[data-state="open"][role="menu"]',
          ) &&
          e.currentTarget.contains(e.target as Node)
        ) {
          e.stopPropagation();
          close();
        }
      }}
    >
      {(started || open) && (
        <section
          id="idot-chat-window"
          hidden={!open}
          className="idot-window"
          role="dialog"
          aria-modal="false"
          aria-label="Little Idot"
        >
          <div className="idot-conversation">
            <LittleIdotChat context={context || world.name} />
          </div>
        </section>
      )}
      <button
        ref={button}
        className="idot-launcher"
        type="button"
        title={open ? "Collapse Little Idot" : "Ask Little Idot"}
        aria-label={open ? "Collapse Little Idot" : "Ask Little Idot"}
        aria-expanded={open}
        aria-controls="idot-chat-window"
        onClick={() => (open ? close() : onOpenChange(true))}
      >
        {open ? <ChevronDown size={25} /> : <img className="idot-launcher-portrait" src="/little-idot.png" alt="" draggable={false} />}
        {!open && active && (
          <span aria-label="Little Idot is working" className="idot-activity" />
        )}
      </button>
    </div>
  );
}

export function EditorLittleIdot() {
  const [open, setOpen] = useState(false);
  return <FloatingLittleIdot open={open} onOpenChange={setOpen} />;
}
