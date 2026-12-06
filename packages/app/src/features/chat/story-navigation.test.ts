import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { act, cloneElement, createElement, type HTMLAttributes, type ReactElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { transform } from "sucrase";
import { create } from "zustand";
import { canSelectStoryOpening } from "@/lib/can-select-story-opening";
import { ModalHeader } from "@/components/ui/modal-surface";
import type { StoryNavigation } from "./chapter-navigation";

test("The opening picker groups by chapter, includes ungrouped starts, and closes after departure", async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const globals = { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const originalFetch = globalThis.fetch;
  const switched: number[] = [], refreshed: unknown[] = [];
  const opening = { id: "opening", role: "assistant", activeSwipeIndex: 0, swipes: [
    { stateSnapshot: { activeGreetingId: "origin" } }, { stateSnapshot: { activeGreetingId: "holder" } }, { stateSnapshot: { activeGreetingId: "lost" } },
  ] };
  const chat = create(() => ({
    session: { id: "play", state: { variables: { hp: 9 }, activeGreetingId: "origin" } },
    messages: [opening], isStreaming: false, hasEarlierMessages: false, readOnly: false,
    switchGreeting: (index: number) => switched.push(index),
    refreshMessages: async (options: unknown) => { refreshed.push(options); },
  }));
  const ui = create<{ storyRoutesOpen: boolean; openStoryRoutes: () => void; closeStoryRoutes: () => void }>((set) => ({
    storyRoutesOpen: false,
    openStoryRoutes: () => set({ storyRoutesOpen: true }), closeStoryRoutes: () => set({ storyRoutesOpen: false }),
  }));
  globalThis.fetch = async () => { throw new Error("The starting picker must not fetch or transition chapters"); };
  const shell = ({ children }: { children: ReactNode }) => createElement("div", null, children);
  const modules: Record<string, unknown> = {
    "react-i18next": { useTranslation: () => ({ t: (key: string, options?: { number: number }) => options ? `Opening ${options.number}` : key }) },
    "@/lib/can-select-story-opening": { canSelectStoryOpening },
    "@/stores/chat": { useChatStore: chat }, "@/stores/ui": { useUiStore: ui },
    "@/components/ui/dialog": {
      Dialog: ({ open, children }: { open: boolean; children: ReactNode }) => open ? shell({ children }) : null,
      DialogContent: ({ showClose = true, children, ...props }: HTMLAttributes<HTMLDivElement> & { showClose?: boolean }) =>
        createElement("div", { role: "dialog", ...props }, children, showClose && createElement("button", { "data-vn-dialog-close": "" })),
      DialogTitle: ({ children }: { children: ReactNode }) => createElement("h2", null, children),
      DialogDescription: ({ children }: { children: ReactNode }) => createElement("p", null, children),
      DialogClose: ({ children }: { children: ReactElement<{ onClick?: () => void }> }) =>
        cloneElement(children, { onClick: ui.getState().closeStoryRoutes }),
    },
    "@/components/ui/modal-surface": { ModalHeader },
  };
  const require = createRequire(import.meta.url);
  const module = { exports: {} as { StoryNavigation: typeof StoryNavigation } };
  const source = readFileSync(new URL("./chapter-navigation.tsx", import.meta.url), "utf8");
  new Function("require", "module", "exports", transform(source, { transforms: ["typescript", "jsx", "imports"], jsxRuntime: "automatic" }).code)((id: string) => modules[id] ?? require(id), module, module.exports);
  const root = createRoot(dom.window.document.getElementById("root")!);
  const render = () => root.render(createElement(module.exports.StoryNavigation, {
    chapters: [{ id: "past", name: "Past chapter", timeline: "Main", date: "2250", greetingIds: ["origin"] }, { id: "future", name: "Future chapter", timeline: "Main", date: "2280", greetingIds: ["holder"] }],
    greetings: [{ id: "holder", name: "Holder" }, { id: "origin", name: "Origin" }],
  }));
  const button = (text: string) => [...dom.window.document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent === text)!;
  try {
    await act(async () => render());
    assert.equal(dom.window.document.querySelector("button"), null, "no floating button on the transcript");
    await act(async () => ui.getState().openStoryRoutes());
    const dialog = dom.window.document.querySelector('[role="dialog"]')!;
    const header = dialog.querySelector("header[data-modal-heading]")!;
    assert.equal(dialog.getAttribute("data-vn-dialog-surface"), "structured");
    assert.equal(header.parentElement, dialog, "the header spans the outer modal surface");
    assert.equal(dialog.querySelectorAll("[data-vn-dialog-close]").length, 1);
    assert.equal(header.querySelector("h2")?.textContent, "openingPicker.title");
    assert.ok(header.querySelector('svg[aria-hidden="true"]'), "the header includes its opening icon");
    assert.equal(dialog.querySelector("[data-vn-dialog-body] > p")?.textContent, "openingPicker.description");
    await act(async () => header.querySelector<HTMLButtonElement>("button")!.click());
    assert.equal(ui.getState().storyRoutesOpen, false);
    await act(async () => ui.getState().openStoryRoutes());
    assert.equal(dom.window.document.querySelector('[role="tablist"]'), null);
    assert.equal(button("Holder").closest("section")?.getAttribute("aria-label"), "Future chapter");
    assert.equal(button("Origin").getAttribute("aria-pressed"), "true");
    await act(async () => button("Holder").click());
    assert.deepEqual(switched, [1], "opening identity follows its saved swipe when lore entries reorder");
    assert.equal(ui.getState().storyRoutesOpen, false);
    await act(async () => ui.getState().openStoryRoutes());
    await act(async () => button("Opening 3").click());
    assert.deepEqual(switched, [1, 2], "unassigned and legacy openings remain playable");
    await act(async () => ui.getState().openStoryRoutes());
    await act(async () => chat.setState({ messages: [opening, { id: "reply", role: "assistant", activeSwipeIndex: 0, swipes: [] }] }));
    assert.equal(dom.window.document.body.textContent, "", "leaving the greeting removes the entire picker");
    await act(async () => ui.getState().openStoryRoutes());
    assert.equal(dom.window.document.body.textContent, "", "a stale bridge cannot reopen it after departure");
    await act(async () => { chat.setState({ messages: [opening], hasEarlierMessages: true }); render(); });
    assert.equal(dom.window.document.body.textContent, "", "a windowed history is not mistaken for a new greeting");
    await act(async () => chat.setState({ hasEarlierMessages: false, isStreaming: true }));
    assert.equal(dom.window.document.body.textContent, "");
    await act(async () => chat.setState({ isStreaming: false, readOnly: true }));
    assert.equal(dom.window.document.body.textContent, "");
    assert.deepEqual(refreshed, [], "starting selection never fetches or appends chapter transition messages");
  } finally {
    await act(async () => root.unmount()); globalThis.fetch = originalFetch; dom.window.close();
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
  }
});
