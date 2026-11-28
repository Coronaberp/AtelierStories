import assert from "node:assert/strict";
import test from "node:test";
import React, { act, createElement } from "react";
import { JSDOM } from "jsdom";

test("player header uses the persona portrait or a fallback and respects role grouping", async () => {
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
  const message = { id: "user", role: "user" as const, content: "Hello", sessionId: "chat", createdAt: "2026-11-28T00:00:00Z" };
  const render = async (user: Api["user"] | undefined, showRoleLabel = true) => {
    const api = { language: "en", entries: [], user } as unknown as Api;
    await act(async () => root.render(createElement(YuminaContext.Provider, { value: api }, createElement(MessageBubble, { message, showRoleLabel }))));
  };
  try {
    await render(undefined);
    assert.equal(container.querySelector(".play-user-speaker .play-message-role")?.textContent, "Player");
    assert.ok(container.querySelector(".play-user-speaker svg"));
    assert.equal(container.querySelector(".play-user-speaker button"), null);
    await render({ name: "Owen Bell", avatar: "/cdn/owen" } as Api["user"]);
    assert.equal(container.querySelector(".play-user-speaker .play-message-role")?.textContent, "Owen Bell");
    const portrait = container.querySelector(".play-user-speaker button.chat-portrait-button");
    assert.equal(portrait?.getAttribute("aria-label"), "View Owen Bell image");
    assert.equal(portrait?.querySelector("img")?.getAttribute("src"), "/cdn/owen");
    await render({ name: "Owen Bell" } as Api["user"], false);
    assert.equal(container.querySelector(".play-user-speaker"), null);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
