import test from "node:test";
import assert from "node:assert/strict";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

test("message delete morph requires a deliberate second press and handles cancel, failure and retry", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost", pretendToBeVisual: true });
  const globals = { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true };
  const originals = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  const root = createRoot(document.getElementById("root")!);
  const appRoot = fileURLToPath(new URL("../../..", import.meta.url));
  const vite = await createServer({ root: appRoot, configFile: false, envFile: false,
    appType: "custom", logLevel: "silent", server: { middlewareMode: true, watch: null }, esbuild: { jsx: "automatic" } });
  try {
    const { MessageDeleteMorph } = await vite.ssrLoadModule("/sandbox/chat/message-delete-morph.tsx");
    let calls = 0;
    let rejectFirst!: (reason?: unknown) => void;
    const props = { disabled: false, prompt: "Delete this message?", warning: "Cannot be undone.", deleteLabel: "Delete", cancelLabel: "Cancel",
      pendingLabel: "Deleting", doneLabel: "Deleted", errorLabel: "Failed", retryLabel: "Retry",
      onConfirm: async () => { calls++; if (calls === 1) await new Promise<void>((_resolve, reject) => { rejectFirst = reject; }); } };
    const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.getAttribute("aria-label") === name || item.textContent === name)!;
    const face = () => document.querySelector<HTMLElement>(".message-delete-morph")!.dataset.state;
    await act(async () => root.render(createElement(MessageDeleteMorph, props)));
    await act(async () => button("Delete this message?").click());
    assert.equal(face(), "confirming");
    assert.equal(document.activeElement, button("Delete"), "the confirmation receives keyboard focus");
    await act(async () => button("Delete").click());
    assert.equal(calls, 0, "a double click cannot immediately confirm deletion");
    await act(async () => button("Cancel").click());
    assert.equal(face(), "idle");
    assert.equal(document.activeElement, button("Delete this message?"));
    await act(async () => button("Delete this message?").click());
    await new Promise((resolve) => setTimeout(resolve, 300));
    await act(async () => button("Delete").click());
    assert.equal(calls, 1);
    assert.equal(face(), "pending");
    assert.equal(document.querySelector('[aria-busy="true"]') !== null, true);
    assert.equal(document.querySelectorAll("button").length, 0, "a pending delete cannot be submitted twice");
    await act(async () => rejectFirst(new Error("offline")));
    assert.equal(face(), "error");
    assert.equal(document.activeElement, button("Retry"));
    await act(async () => button("Retry").click());
    assert.equal(calls, 2);
    assert.equal(face(), "done");
    await act(async () => document.querySelector<HTMLElement>(".message-delete-morph")!.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    assert.equal(face(), "idle");
  } finally {
    await act(async () => root.unmount());
    await vite.close();
    dom.window.close();
    for (const [key, descriptor] of originals) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
  }
});
