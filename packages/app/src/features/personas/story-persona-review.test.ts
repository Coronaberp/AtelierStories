import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { act, createElement, type ReactNode } from "react";
import { transform } from "sucrase";
import type { StoryPersonaReview } from "./story-persona-review";

test("story adaptation previews the opening stats and waits for the player's choice", async () => {
  const dom = new JSDOM("<div id='root'></div>");
  const previous = new Map<string, PropertyDescriptor | undefined>();
  const set = (key: string, value: unknown) => {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  set("window", dom.window); set("document", dom.window.document); set("IS_REACT_ACT_ENVIRONMENT", true);
  let htmlResponse = false;
  let sent: Record<string, unknown> = {};
  set("fetch", async (_url: string, init: RequestInit) => {
    if (htmlResponse) return new Response("<!DOCTYPE html><title>Unavailable</title>", {
      status: 403, headers: { "Content-Type": "text/html" },
    });
    sent = JSON.parse(String(init.body));
    return Response.json({ data: { personaStats: [{ value: 2, evidence: "Software debugger" }], backstory: "Port clockmaker", appearance: null, personality: "Patient" } });
  });
  const require = createRequire(import.meta.url);
  const shell = ({ children }: { children?: ReactNode }) => createElement("div", null, children);
  const modules: Record<string, unknown> = {
    "@/components/ui/dialog": { Dialog: shell, DialogContent: shell, DialogTitle: shell },
    "@/components/ui/button": { Button: (props: Record<string, unknown>) => createElement("button", props) },
  };
  const module = { exports: {} as { StoryPersonaReview: typeof StoryPersonaReview } };
  const code = readFileSync(new URL("./story-persona-review.tsx", import.meta.url), "utf8").replaceAll("import.meta.env.VITE_API_URL", '""');
  new Function("require", "module", "exports", transform(code, { transforms: ["typescript", "jsx", "imports"], jsxRuntime: "automatic" }).code)(
    (id: string) => modules[id] ?? require(id), module, module.exports);
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(dom.window.document.querySelector("#root")!);
  try {
    const decisions: unknown[] = [];
    const draft = { name: "Alex", backstory: "Software debugger", appearance: null, personality: "Patient", avatarUrl: null, note: "private note" };
    const world = { name: "Port", schema: { variables: [{ id: "coin", name: "Coins", type: "number", defaultValue: 8 }], entries: [
      { id: "arrival", name: "Arrival", enabled: true, role: "greeting", initialVariables: { coin: 3 } },
    ] } };
    await act(async () => root.render(createElement(module.exports.StoryPersonaReview, { draft, world, onClose() {},
      async onUse(persona, adapted) { decisions.push([persona.backstory, adapted]); } })));
    assert.deepEqual((sent.story as { stats: unknown }).stats, [{ id: "coin", name: "Coins", value: 3 }]);
    assert.doesNotMatch(JSON.stringify(sent), /private note/);
    assert.match(dom.window.document.body.textContent!, /Software debugger/);
    assert.match(dom.window.document.body.textContent!, /Port clockmaker/);
    assert.match(dom.window.document.querySelector("tbody td")!.textContent!, /^2From profile/);
    assert.deepEqual(decisions, []);
    for (const button of dom.window.document.querySelectorAll("footer button")) await act(async () => (button as HTMLButtonElement).click());
    assert.deepEqual(decisions, [["Software debugger", false], ["Port clockmaker", true]]);
    htmlResponse = true;
    await act(async () => root.render(createElement(module.exports.StoryPersonaReview, { draft, world: { ...world, name: "Another port" }, onClose() {}, async onUse() {} })));
    const alert = dom.window.document.querySelector('[role="alert"]')?.textContent;
    assert.match(alert ?? "", /blocked the preview request/);
    assert.doesNotMatch(alert ?? "", /DOCTYPE|Unexpected token/);
    assert.ok(dom.window.document.querySelector<HTMLButtonElement>("footer button:last-child")?.disabled);
  } finally {
    await act(async () => root.unmount()); dom.window.close();
    for (const [key, desc] of previous) { if (desc) Object.defineProperty(globalThis, key, desc); else Reflect.deleteProperty(globalThis, key); }
  }
});
