import assert from "node:assert/strict";
import test from "node:test";
import React, { act, createElement, type ComponentProps } from "react";
import { JSDOM } from "jsdom";

test("stat receipts identify increases and decreases while retaining nonnumeric changes", async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, React, IS_REACT_ACT_ENVIRONMENT: true };
  const descriptors = Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const { createRoot } = await import("react-dom/client");
  const { MessageBubble } = await import("../../../sandbox/chat/message-bubble");
  const { YuminaContext } = await import("../../../sandbox/sandbox-context");
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  type Api = NonNullable<React.ContextType<typeof YuminaContext>>;
  const api = { language: "en", entries: [] } as unknown as Api;
  const message = { id: "receipt", role: "assistant", content: "The scene continues.", statReceipts: [
    { label: "Crowns", before: 1999999950, after: 1999999850 },
    { label: "Reputation", before: 50, after: 53 },
    { label: "Title", before: "Novice", after: "Adept" },
  ] } as ComponentProps<typeof MessageBubble>["message"];
  try {
    await act(async () => root.render(createElement(YuminaContext.Provider, { value: api }, createElement(MessageBubble, { message }))));
    assert.equal(container.querySelector('.classic-receipts strong[data-direction="decrease"]')?.textContent, "-100");
    assert.equal(container.querySelector('.classic-receipts strong[data-direction="increase"]')?.textContent, "+3");
    assert.equal(container.querySelectorAll('.classic-receipts strong').length, 2);
    assert.match(container.querySelector('.classic-receipts')!.textContent!, /Novice → Adept/);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
