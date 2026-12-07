import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { findOpeningPreviewScrollport } from "../../../../sandbox/chat/opening-preview-scroll";

function preview(test: TestContext, markup: string) {
  const dom = new JSDOM(markup);
  test.after(() => dom.window.close());
  const doc = dom.window.document;

  const measure = (id: string, width: number, height: number, scrollHeight: number, x = 0, y = 0) => {
    const node = doc.getElementById(id)!;
    Object.defineProperties(node, {
      clientHeight: { configurable: true, value: height },
      scrollHeight: { configurable: true, value: scrollHeight },
      getBoundingClientRect: { configurable: true, value: () => new dom.window.DOMRect(x, y, width, height) },
    });
    return node;
  };
  return { measure };
}

test("opening controls prefer the injected transcript over other custom scroll panes", (context) => {
  const { measure } = preview(context, `
    <main id="preview">
      <aside id="notes" role="log" style="overflow-y: auto"></aside>
      <div id="transcript" class="play-message-scroll" style="overflow-y: auto"></div>
    </main>
    <div id="outside" class="play-message-scroll" style="overflow-y: auto"></div>
  `);
  const host = measure("preview", 600, 360, 360);
  const notes = measure("notes", 280, 300, 700);
  const transcript = measure("transcript", 220, 250, 1100, 285);
  measure("outside", 700, 500, 1100);
  assert.equal(findOpeningPreviewScrollport(host, new WeakSet([notes])), transcript);
});

test("a custom transcript's marked log may be nested inside its scroller", (context) => {
  const { measure } = preview(context, `
    <main id="preview">
      <aside id="notes" style="overflow-y: scroll"></aside>
      <section id="reader" style="overflow-y: auto"><div role="log">Opening text</div></section>
    </main>
  `);
  const host = measure("preview", 600, 360, 360);
  const notes = measure("notes", 360, 350, 700);
  const reader = measure("reader", 230, 300, 1100, 365);
  assert.equal(findOpeningPreviewScrollport(host, new WeakSet([notes])), reader);
});

test("unmarked custom previews favor a reader's scroller and skip hidden or out-of-view panes", (context) => {
  const { measure } = preview(context, `
    <main id="preview">
      <aside id="aside" style="overflow-y: auto"></aside>
      <section id="reader" style="overflow-y: auto"></section>
      <div id="hidden" aria-hidden="true" style="overflow-y: auto"></div>
      <div id="offscreen" style="overflow-y: auto"></div>
      <section id="dialog" role="dialog" style="overflow-y: auto"></section>
    </main>
  `);
  const host = measure("preview", 600, 360, 360);
  const aside = measure("aside", 180, 200, 350);
  const reader = measure("reader", 380, 340, 1100, 200);
  const hidden = measure("hidden", 600, 360, 1100);
  const offscreen = measure("offscreen", 600, 360, 1100, 620);
  const dialog = measure("dialog", 600, 360, 1100);
  assert.equal(findOpeningPreviewScrollport(host, new WeakSet([hidden, offscreen, dialog])), reader);
  assert.equal(findOpeningPreviewScrollport(host, new WeakSet([aside])), aside);
});

test("a VN jumps within overflowing passage text and leaves a paginated passage alone", (context) => {
  const { measure } = preview(context, `
    <main id="preview">
      <section class="vn-dialogue"><div id="passage" class="vn-text" style="overflow-y: auto"></div></section>
      <aside id="menu" style="overflow-y: auto"></aside>
    </main>
  `);
  const host = measure("preview", 600, 360, 360);
  const passage = measure("passage", 450, 230, 480);
  const menu = measure("menu", 580, 260, 700);
  assert.equal(findOpeningPreviewScrollport(host, new WeakSet([menu])), passage);
  measure("passage", 450, 230, 230);
  assert.equal(findOpeningPreviewScrollport(host, new WeakSet([menu])), null);
});
