import { getParentOrigin } from "../protocol";

export const MAX_WARMED_CHAT_PORTRAITS = 24;

/** Retain only a small working set of display-sized images, never the roster. */
export function createPortraitCache(limit = MAX_WARMED_CHAT_PORTRAITS, image = () => new (globalThis.Image ?? window.Image)()) {
  const entries = new Map<string, HTMLImageElement>();
  return {
    get size() { return entries.size; },
    has: (url: string) => entries.has(url),
    warm(url: string) {
      if (!url || limit <= 0) return;
      let entry = entries.get(url);
      if (entry) entries.delete(url);
      else { entry = image(); entry.decoding = "async"; entry.src = url; }
      entries.set(url, entry);
      while (entries.size > limit) entries.delete(entries.keys().next().value!);
    },
  };
}
const portraits = createPortraitCache();

/** Only our existing CDN variant changes; external art and master refs stay exact. */
export function chatPortraitUrl(ref: string, parentOrigin: string): string {
  try {
    const parent = new URL(parentOrigin).origin;
    const url = new URL(ref, parent);
    const configured = import.meta.env?.VITE_API_URL;
    const api = configured ? new URL(configured, parent).origin : parent;
    if (![parent, api].includes(url.origin)
      || !/^\/cdn\/(?:[0-9a-f-]{36}|key\/[\w-]+)$/i.test(url.pathname)) return ref;
    url.searchParams.set("variant", "portrait");
    return ref.startsWith("/") ? url.pathname + url.search + url.hash : url.href;
  } catch { return ref; }
}

import { useEffect, useLayoutEffect, useRef, useState, type Ref } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { X } from "lucide-react";
import { SandboxPlatformOverlay } from "../platform-overlay-portal";

interface ChatPortraitProps {
  src: string;
  name: string;
  className?: string;
  imageClassName?: string;
  imageRef?: Ref<HTMLImageElement>;
}

function supportsPortraitHover() {
  return window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;
}

export function ChatPortrait({ src, name, className, imageClassName, imageRef }: ChatPortraitProps) {
  const display = chatPortraitUrl(src, getParentOrigin());
  const [failed, setFailed] = useState<string | null>(null);
  const resolved = failed === display ? src : display;
  useEffect(() => { portraits.warm(resolved); }, [resolved]);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pointerType = useRef("");
  const label = `View ${name} image`;

  useLayoutEffect(() => {
    if (viewerOpen && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [viewerOpen]);

  return <>
    <Tooltip.Provider delayDuration={500} disableHoverableContent={false}>
      <Tooltip.Root open={hoverOpen} onOpenChange={open => setHoverOpen(open && supportsPortraitHover())}>
        <Tooltip.Trigger asChild>
          <button
            ref={trigger}
            type="button"
            className={`chat-portrait-button ${className ?? ""}`}
            aria-label={label}
            onPointerDown={event => { pointerType.current = event.pointerType; }}
            onClick={event => {
              event.stopPropagation();
              const touch = event.detail !== 0 && pointerType.current === "touch";
              if (touch || !supportsPortraitHover()) {
                setHoverOpen(false);
                setViewerOpen(true);
              } else {
                // The keyboard can explicitly open the same preview as hover.
                event.preventDefault();
                setHoverOpen(true);
              }
            }}
          >
            <img ref={imageRef} src={resolved} decoding="async" onError={() => { if (resolved !== src) setFailed(display); }} alt="" className={imageClassName} draggable={false} />
          </button>
        </Tooltip.Trigger>
        {hoverOpen && <SandboxPlatformOverlay>
          <Tooltip.Content
            className="chat-portrait-hover-card"
            aria-label={`${name} portrait preview`}
            side="bottom"
            align="start"
            sideOffset={8}
            collisionPadding={12}
          >
            <img src={src} alt="" draggable={false} />
            <span>{name}</span>
          </Tooltip.Content>
        </SandboxPlatformOverlay>}
      </Tooltip.Root>
    </Tooltip.Provider>
    {viewerOpen && <SandboxPlatformOverlay>
      <dialog
        ref={dialog}
        className="chat-portrait-preview"
        aria-label={name}
        onClose={() => {
          setViewerOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={event => {
          event.stopPropagation();
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <img src={src} alt={name} draggable={false} />
        <button type="button" aria-label="Close image" onClick={() => dialog.current?.close()}>
          <X size={22} aria-hidden="true" />
        </button>
      </dialog>
    </SandboxPlatformOverlay>}
  </>;
}
