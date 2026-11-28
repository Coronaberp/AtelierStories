import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement, StrictMode } from "react";
import { JSDOM } from "jsdom";
import { chatTabTitle, sessionOrdinal, useChatTabTitle } from "./chat-tab-title";

test("chat tab title uses the displayed card name and thread name", () => {
  assert.equal(chatTabTitle({ id: "1", name: "  Moonlit garden  ", world: { name: " [Chat] Iris " } }), "Iris · Moonlit garden");
  assert.equal(chatTabTitle({ id: "2", name: "Opening", world: { name: "[VN] 星の旅" } }), "星の旅 · Opening");
  assert.equal(chatTabTitle({ id: "3", name: null, world: { name: "Iris" } }), "Iris · Session");
  assert.equal(chatTabTitle({ id: "3", name: null, world: { name: "Iris" } }, 2), "Iris · Session 2");
  assert.equal(chatTabTitle({ id: "4", name: "A thread", world: null }), "A thread");
  assert.equal(chatTabTitle({ id: "5", name: " ", world: null }), "Session");
  assert.equal(chatTabTitle(null), "AtelierStories");
});

test("unnamed sessions use the same creation-order numbering as the session manager", () => {
  const sessions = [
    { id: "later", createdAt: "2026-11-28T10:00:00Z" },
    { id: "earlier", createdAt: "2026-11-27T10:00:00Z" },
  ];
  assert.equal(sessionOrdinal(sessions, "earlier"), 1);
  assert.equal(sessionOrdinal(sessions, "later"), 2);
  assert.equal(sessionOrdinal(sessions, "missing"), null);
});

test("only the active matching chat owns the title", async () => {
  const dom = new JSDOM('<!doctype html><title>AtelierStories</title><div id="root"></div>');
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(dom.window.document.getElementById("root")!);
  type FixtureProps = { id: string; active: boolean; session: Parameters<typeof chatTabTitle>[0] };
  function Fixture({ id, active, session }: FixtureProps) {
    useChatTabTitle(id, session, active);
    return null;
  }
  const render = async (props: FixtureProps) => {
    await act(async () => root.render(createElement(StrictMode, null, createElement(Fixture, props))));
  };
  try {
    const first = { id: "1", name: "First", world: { name: "[Chat] Iris" } };
    await render({ id: "1", active: true, session: first });
    assert.equal(dom.window.document.title, "Iris · First");
    await render({ id: "1", active: true, session: { ...first, name: "Renamed" } });
    assert.equal(dom.window.document.title, "Iris · Renamed");
    await render({ id: "2", active: true, session: first });
    assert.equal(dom.window.document.title, "AtelierStories", "Do not show the previous session while the next loads");
    const second = { id: "2", name: "Second", world: { name: "Sage" } };
    await render({ id: "2", active: true, session: second });
    assert.equal(dom.window.document.title, "Sage · Second");
    await render({ id: "2", active: false, session: second });
    assert.equal(dom.window.document.title, "AtelierStories", "Leaving chat restores the app title");
    dom.window.document.title = "Another page";
    await render({ id: "2", active: false, session: { ...second, name: "Hidden rename" } });
    assert.equal(dom.window.document.title, "Another page", "A hidden persistent chat cannot overwrite another page");
    await render({ id: "2", active: true, session: second });
    assert.equal(dom.window.document.title, "Sage · Second");
  } finally {
    await act(async () => root.unmount());
    assert.equal(dom.window.document.title, "AtelierStories");
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

test("unnamed chat titles resolve their session number without leaking stale lookups", async () => {
  const dom = new JSDOM('<!doctype html><title>AtelierStories</title><div id="root"></div>');
  const requests: Array<{ url: string; signal: AbortSignal | null | undefined; resolve: (response: Response) => void }> = [];
  const mockFetch: typeof fetch = (input, init) => new Promise((resolve) => {
    requests.push({ url: String(input), signal: init?.signal, resolve });
  });
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true, fetch: mockFetch };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(dom.window.document.getElementById("root")!);
  type FixtureProps = { id: string; session: Parameters<typeof chatTabTitle>[0] };
  function Fixture({ id, session }: FixtureProps) {
    useChatTabTitle(id, session, true);
    return null;
  }
  const render = async (props: FixtureProps) => {
    await act(async () => root.render(createElement(Fixture, props)));
  };
  try {
    await render({ id: "1", session: { id: "1", worldId: "world one", world: { name: "Iris" } } });
    assert.equal(dom.window.document.title, "Iris · Session");
    assert.equal(requests[0]?.url, "/api/sessions?worldId=world%20one");

    await render({ id: "2", session: { id: "2", worldId: "world-two", world: { name: "Sage" } } });
    assert.equal(requests[0]?.signal?.aborted, true);
    await act(async () => {
      requests[0]!.resolve(new Response(JSON.stringify({ data: [{ id: "1", createdAt: "2026-01-01" }] })));
    });
    assert.equal(dom.window.document.title, "Sage · Session");

    await act(async () => {
      requests[1]!.resolve(new Response(JSON.stringify({ data: [
        { id: "2", createdAt: "2026-02-01" },
        { id: "older", createdAt: "2026-01-01" },
      ] })));
    });
    assert.equal(dom.window.document.title, "Sage · Session 2");
    await render({ id: "2", session: { id: "2", name: "Renamed", worldId: "world-two", world: { name: "Sage" } } });
    assert.equal(dom.window.document.title, "Sage · Renamed");
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
