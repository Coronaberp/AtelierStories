import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { act, createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { transform } from "sucrase";

test("Classic and default chat offer opening selection only inside Story tools at the greeting", async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const globals = { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  let opened = 0;
  const greeting = { role: "assistant", swipes: [{ content: "One" }, { content: "Two" }], model: null as string | null };
  const api = { sessionId: "play", personaSelectable: true, readOnly: false, isStreaming: false, hasEarlierMessages: false,
    getModels: async () => ({ models: [] }), pendingChoices: [], language: "en", messages: [greeting], variables: {}, openStoryRoutes: () => { opened++; } };
  const require = createRequire(import.meta.url);
  const cache = new Map<string, { exports: Record<string, ComponentType<Record<string, unknown>>> }>();
  function load(file: string): Record<string, ComponentType<Record<string, unknown>>> {
    if (cache.has(file)) return cache.get(file)!.exports;
    const module = { exports: {} as Record<string, ComponentType<Record<string, unknown>>> }; cache.set(file, module);
    const mocks: Record<string, unknown> = {
      "../sandbox-context": { useYumina: () => api },
      "../chat/message-list": { MessageList: () => createElement("div", { "data-messages": "" }, "Greeting content") },
      "./message-list": { MessageList: () => createElement("div", { "data-messages": "" }, "Greeting content") },
      "./stats-launcher": { StatsLauncher: () => null },
      "./story-memory-launcher": { StoryMemoryLauncher: () => null },
      "./model-selection.svg?raw": "",
      "../protocol": { wrapMessage: (value: unknown) => value, postToParentWindow() {} },
      "@yumina/shared": { PLAY_MODELS: [] },
      "../chat/markdown": { renderMessage: (text: string) => text },
    };
    new Function("require", "module", "exports", transform(readFileSync(file, "utf8"), {
      transforms: ["typescript", "jsx", "imports"], jsxRuntime: "automatic",
    }).code)((id: string) => {
      if (id in mocks) return mocks[id];
      if (id.startsWith(".")) {
        const local = resolve(dirname(file), id);
        const target = [local, local + ".tsx", local + ".ts"].find(path => existsSync(path));
        if (target) return load(target);
      }
      return require(id);
    }, module, module.exports);
    return module.exports;
  }
  const root = createRoot(dom.window.document.getElementById("root")!);
  const variants = [
    load(new URL("../../../sandbox/building-blocks/chat.tsx", import.meta.url).pathname).Chat!,
    load(new URL("../../../sandbox/chat/chat-canvas.tsx", import.meta.url).pathname).ChatCanvas!,
  ];
  try {
    for (const Component of variants) {
      const render = () => root.render(createElement(Component));
      Object.assign(api, { messages: [greeting], personaSelectable: true, readOnly: false, isStreaming: false, hasEarlierMessages: false });
      await act(async () => render());
      const doc = dom.window.document;
      const menu = doc.querySelector<HTMLElement>(".classic-menu")!;
      const button = () => [...doc.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent === "Choose opening");
      assert.ok(menu.hidden);
      assert.ok(button() && menu.contains(button()!));
      assert.equal(doc.querySelector("[data-chat-routes]"), null);
      assert.equal(menu.textContent?.includes("Branches"), false);
      await act(async () => doc.querySelector<HTMLButtonElement>('[aria-label="Story tools"]')!.click());
      assert.equal(menu.hidden, false);
      const before = opened;
      await act(async () => button()!.click());
      assert.equal(opened, before + 1);
      assert.ok(menu.hidden);
      for (const changes of [
        { isStreaming: true }, { hasEarlierMessages: true }, { readOnly: true }, { personaSelectable: false },
        { messages: [greeting, { ...greeting, role: "user" }] }, { messages: [{ ...greeting, model: "generated" }] }, { messages: [] },
      ]) {
        Object.assign(api, { messages: [greeting], personaSelectable: true, readOnly: false, isStreaming: false, hasEarlierMessages: false }, changes);
        await act(async () => render());
        assert.equal(button(), undefined, JSON.stringify(changes));
      }
    }
  } finally {
    await act(async () => root.unmount()); dom.window.close();
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
  }
});
