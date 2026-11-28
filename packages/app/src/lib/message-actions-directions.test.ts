import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { act, createElement } from "react";
import { JSDOM } from "jsdom";
import { transform } from "sucrase";

test("message actions submit optional directions with Ctrl or Cmd+Enter", async (t) => {
  const dom = new JSDOM('<div id="root"></div>', { url: "https://synthetic.test" });
  const win = dom.window;
  const globals = { window: win, document: win.document, navigator: win.navigator, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const { createRoot } = await import("react-dom/client");
  const require = createRequire(import.meta.url);
  const calls: Array<{ action: string; id?: string; directions?: string }> = [];
  const api = {
    language: "en", isStreaming: false,
    regenerateMessage: (id: string, directions?: string) => calls.push({ action: "regenerate", id, directions }),
    continueLastMessage: (directions?: string) => calls.push({ action: "continue", directions }),
  };
  const empty = () => null;
  const mocks: Record<string, unknown> = {
    "../sandbox-context": { useYumina: () => api },
    "./i18n": { makeChatT: () => (key: string) => key },
    "../../src/components/ui/dialog": {
      Dialog: empty, DialogContent: empty, DialogDescription: empty,
      DialogFooter: empty, DialogHeader: empty, DialogTitle: empty,
    },
    "../../src/components/ui/hold-to-confirm": { HoldToConfirm: empty },
    "../../src/lib/composer-message-limit": { MAX_USER_MESSAGE_CHARS: 50_000 },
  };
  const source = readFileSync(new URL("../../sandbox/chat/message-actions.tsx", import.meta.url), "utf8");
  const module = { exports: {} as { MessageActions: React.ComponentType<Record<string, unknown>> } };
  new Function("require", "module", "exports", transform(source, {
    transforms: ["typescript", "jsx", "imports"], jsxRuntime: "automatic",
  }).code)((id: string) => mocks[id] ?? (id.endsWith(".png") ? "" : require(id)), module, module.exports);

  async function withAction(action: "continue" | "regenerate", check: (input: HTMLTextAreaElement) => Promise<void>) {
    calls.length = 0;
    const root = createRoot(win.document.getElementById("root")!);
    try {
      await act(async () => root.render(createElement(module.exports.MessageActions, {
        message: { id: "reply-1", role: "assistant", content: "A reply" },
        isLastAssistant: true, isLastMessage: true, onEditStart: () => {},
      })));
      const actionButton = win.document.querySelector<HTMLButtonElement>(`button[aria-label="${action}"]`);
      assert.ok(actionButton);
      await act(async () => actionButton.click());
      const input = win.document.querySelector<HTMLTextAreaElement>(".classic-directions textarea");
      assert.ok(input);
      assert.equal(win.document.querySelector(".classic-directions button[type=submit]")?.getAttribute("aria-keyshortcuts"), "Control+Enter Meta+Enter");
      await check(input);
    } finally {
      await act(async () => root.unmount());
    }
  }
  async function press(input: HTMLTextAreaElement, options: KeyboardEventInit = {}) {
    const event = new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...options });
    await act(async () => input.dispatchEvent(event));
    return event;
  }
  async function fill(input: HTMLTextAreaElement, value: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new win.Event("input", { bubbles: true }));
    });
  }

  try {
    for (const action of ["continue", "regenerate"] as const) {
      await t.test(`${action}: plain Enter leaves the draft open; empty Ctrl+Enter submits`, async () => withAction(action, async input => {
        assert.equal((await press(input)).defaultPrevented, false);
        assert.deepEqual(calls, []);
        assert.equal((await press(input, { ctrlKey: true })).defaultPrevented, true);
        assert.deepEqual(calls, [{ action, ...(action === "regenerate" ? { id: "reply-1" } : {}), directions: undefined }]);
        assert.equal(win.document.querySelector(".classic-directions"), null);
      }));
      await t.test(`${action}: the icon submits blank directions`, async () => withAction(action, async () => {
        const submit = win.document.querySelector<HTMLButtonElement>(".classic-directions button[type=submit]")!;
        assert.equal(submit.disabled, false);
        await act(async () => submit.click());
        assert.deepEqual(calls, [{ action, ...(action === "regenerate" ? { id: "reply-1" } : {}), directions: undefined }]);
      }));
      await t.test(`${action}: Cmd+Enter sends multiline directions`, async () => withAction(action, async input => {
        await fill(input, "  First line\nSecond line  ");
        await press(input, { metaKey: true });
        assert.deepEqual(calls, [{ action, ...(action === "regenerate" ? { id: "reply-1" } : {}), directions: "First line\nSecond line" }]);
      }));
    }
    await t.test("IME composition does not submit a candidate", async () => withAction("continue", async input => {
      for (const options of [{ ctrlKey: true, isComposing: true }, { ctrlKey: true, keyCode: 229 }]) {
        assert.equal((await press(input, options)).defaultPrevented, false);
      }
      assert.deepEqual(calls, []);
    }));
  } finally {
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
