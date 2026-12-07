import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import "./story-card-article.css";

type CardOrigin = {
  worldId: string;
  card: WeakRef<HTMLElement>;
  index: number;
  top: number;
  url: string;
};

let origin: CardOrigin | undefined;
let cancelTransition: (() => void) | undefined;
let runNumber = 0;
const transitionName = "story-card-article";

function storyElements(attribute: string, id: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(`[${attribute}="${CSS.escape(id)}"]`));
}

function findCard(source: CardOrigin) {
  const original = source.card.deref();
  if (original?.isConnected) return original;
  const matches = storyElements("data-story-card", source.worldId);
  return matches[source.index] ?? matches[0];
}

// A route can mount its destination after navigation resolves. Bound the wait
// so the browser never holds a frozen screenshot while remote data loads.
function waitForSurface(find: () => HTMLElement | undefined, timeout = 460): Promise<HTMLElement | undefined> {
  const mounted = find();
  if (mounted) return Promise.resolve(mounted);
  return new Promise(resolve => {
    const finish = (element?: HTMLElement) => {
      observer.disconnect();
      window.clearTimeout(timer);
      resolve(element);
    };
    const observer = new MutationObserver(() => {
      const element = find();
      if (element) finish(element);
    });
    const timer = window.setTimeout(() => finish(), timeout);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-story-article", "data-story-card"] });
  });
}

function morph(
  from: HTMLElement,
  change: () => void,
  destination: () => HTMLElement | undefined,
  arrived: (element: HTMLElement) => void,
) {
  const run = ++runNumber;
  cancelTransition?.();
  const animated = typeof document.startViewTransition === "function"
    && !matchMedia("(prefers-reduced-motion: reduce)").matches
    && !document.hidden;
  let target: HTMLElement | undefined;
  const update = async () => {
    if (run !== runNumber) return;
    // The source can stay mounted behind an article dialog.
    from.style.removeProperty("view-transition-name");
    change();
    target = await waitForSurface(destination);
    if (!target || run !== runNumber) return;
    arrived(target);
    if (animated) target.style.viewTransitionName = transitionName;
  };
  if (!animated) {
    void update();
    return;
  }
  from.style.viewTransitionName = transitionName;
  const root = document.documentElement;
  root.dataset.storyMorph = "";
  const transition = document.startViewTransition(update);
  // Skipping a visual transition still applies its navigation callback.
  void transition.ready.catch(() => {});
  const clean = () => {
    if (run !== runNumber) return;
    from.style.removeProperty("view-transition-name");
    target?.style.removeProperty("view-transition-name");
    delete root.dataset.storyMorph;
    cancelTransition = undefined;
  };
  cancelTransition = () => {
    transition.skipTransition();
    from.style.removeProperty("view-transition-name");
    target?.style.removeProperty("view-transition-name");
    delete root.dataset.storyMorph;
    cancelTransition = undefined;
  };
  void transition.finished.then(clean, clean);
}

// A router can unmount the reader during the browser's popstate dispatch.
// The launching card owns this listener so route cleanup cannot remove it early.
function handleStoryPop() {
  const source = origin;
  if (!source || location.href !== source.url) return;
  void waitForSurface(() => {
    if (storyElements("data-story-article", source.worldId).length) return undefined;
    return findCard(source);
  }, 1800).then(card => {
    if (card && source === origin && location.href === source.url) {
      returnToCard(card, source.top);
      forgetOrigin();
    }
  });
}

function forgetOrigin() {
  origin = undefined;
  window.removeEventListener("popstate", handleStoryPop, true);
}

export function openStoryCard(card: HTMLElement, worldId: string, open: () => void) {
  if (cancelTransition && origin?.worldId === worldId && origin.card.deref() === card) return;
  const matches = storyElements("data-story-card", worldId);
  origin = { worldId, card: new WeakRef(card), index: matches.indexOf(card), top: card.getBoundingClientRect().top, url: location.href };
  window.addEventListener("popstate", handleStoryPop, true);
  morph(card, open, () => storyElements("data-story-article", worldId)[0], surface => {
    if (surface.contains(document.activeElement)) return;
    surface.focus({ preventScroll: true });
  });
}

function returnToCard(card: HTMLElement, top: number) {
  // Lists can remount on route changes. Restore the slot before taking its
  // snapshot, including when the app shell owns mobile document scrolling.
  const distance = card.getBoundingClientRect().top - top;
  if (Math.abs(distance) > 1) {
    let scrollport = card.parentElement;
    while (scrollport && !(scrollport.scrollHeight > scrollport.clientHeight && /auto|scroll/.test(getComputedStyle(scrollport).overflowY))) {
      scrollport = scrollport.parentElement;
    }
    (scrollport ?? window).scrollBy({ top: distance, behavior: "instant" });
  }
  const trigger = card.matches("[data-story-card-trigger]") ? card : card.querySelector<HTMLElement>("[data-story-card-trigger]");
  trigger?.focus({ preventScroll: true });
}

type Pull = { pointer: number; y: number; x: number; started: number; distance: number; base: string; inline: string };

export function useStoryArticle(worldId: string, onBack: () => void) {
  const articleRef = useRef<HTMLDivElement>(null);
  const pull = useRef<Pull | null>(null);
  const closing = useRef(false);
  const returnAnimation = useRef<Animation | null>(null);

  const resetPull = useCallback((rebound = false) => {
    const surface = articleRef.current;
    const gesture = pull.current;
    pull.current = null;
    if (!surface || !gesture) return;
    const displaced = surface.style.transform;
    surface.style.transform = gesture.inline;
    if (rebound && gesture.distance > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      returnAnimation.current = surface.animate([{ transform: displaced }, { transform: gesture.base }], {
        duration: 170, easing: "ease-out",
      });
    }
  }, []);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const source = origin?.worldId === worldId ? origin : undefined;
    const surface = articleRef.current;
    if (source && surface) {
      morph(surface, () => { resetPull(); onBack(); }, () => {
        // A modal can still own focus while its exit is committing.
        if (surface.isConnected && surface.dataset.storyArticle === worldId) return undefined;
        return findCard(source);
      }, card => returnToCard(card, source.top));
      forgetOrigin();
    } else {
      resetPull();
      onBack();
    }
  }, [worldId, onBack, resetPull]);

  useEffect(() => { closing.current = false; }, [worldId]);

  // The detail route owns Escape. A dialog or menu above it handles its own key.
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const surface = articleRef.current;
      if (event.key !== "Escape" || event.defaultPrevented || !surface || surface.closest('[role="dialog"]')) return;
      const overlays = document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]');
      if (Array.from(overlays).some(overlay =>
        !overlay.closest('[inert], [hidden], [aria-hidden="true"]')
        && overlay.getClientRects().length > 0 && getComputedStyle(overlay).visibility === "visible"
      )) return;
      if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable=true]')) return;
      event.preventDefault();
      close();
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [close]);

  const dragHandleProps = {
    "data-story-drag-handle": "",
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      const surface = articleRef.current;
      if (!surface || !event.isPrimary || event.button !== 0 || closing.current) return;
      returnAnimation.current?.cancel();
      pull.current = { pointer: event.pointerId, y: event.clientY, x: event.clientX, started: performance.now(), distance: 0,
        base: getComputedStyle(surface).transform, inline: surface.style.transform };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      const gesture = pull.current;
      const surface = articleRef.current;
      if (!gesture || !surface || gesture.pointer !== event.pointerId) return;
      const down = Math.max(0, event.clientY - gesture.y);
      if (!gesture.distance && down < Math.abs(event.clientX - gesture.x)) return;
      gesture.distance = down;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const scale = 1 - Math.min(.16, down / 1600);
        const base = gesture.base === "none" ? "" : gesture.base;
        surface.style.transform = `translateY(${Math.min(down * .65, 130)}px) scale(${scale}) ${base}`;
      }
    },
    onPointerUp(event: ReactPointerEvent<HTMLElement>) {
      if (pull.current?.pointer !== event.pointerId) return;
      const { distance, started } = pull.current;
      if (distance >= 75 || (distance >= 32 && distance / Math.max(1, performance.now() - started) > .75)) close();
      else resetPull(true);
    },
    onLostPointerCapture() { if (!closing.current) resetPull(true); },
    onPointerCancel() { resetPull(true); },
  };
  return { articleRef, close, dragHandleProps };
}
