import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { act, createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { transform } from "sucrase";
import { create } from "zustand";
import type { PersonaSelection } from "@yumina/shared";
import type { SessionPickerModalProps } from "./session-picker-modal";

for (const mode of ["single", "language", "versions"] as const) {
  test(`new-session ${mode} path waits for a successful persona selection, including before React rerenders`, async () => {
    const dom = new JSDOM('<div id="root"></div>', { url: "https://test.local" });
    const globals = { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true };
    const previous = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => Response.json({ data: [] });
    const store = create(() => ({ savingSelection: false, selectionFailed: false }));
    const variants = mode === "single" ? [] : [
      { id: "world", name: "First", language: "en" },
      { id: "other", name: "Second", language: mode === "language" ? "zh" : "en" },
    ];
    const t = (key: string) => key;
    const modules: Record<string, unknown> = {
      "react-i18next": { useTranslation: () => ({ t, i18n: { language: "en" } }) },
      "@/features/sessions/session-library": { SessionLibrary: () => null },
      "@/stores/personas": { usePersonasStore: store },
      "@/lib/auth-client": { useSession: () => ({ data: { user: { id: "user" } } }) },
      "@/lib/session-picker-cache": { getCachedSessions: () => [], setCachedSessions: () => {} },
      "@/lib/feedback": { feedback: {} }, "@/lib/playtime": {}, "@/lib/format-time": {},
      "@/lib/languages": { LANGUAGE_SHORT: {}, variantRowLabels: () => new Map() },
      "@/components/session-modal-styles": {},
      "@/components/ui/hold-to-confirm": { HoldToConfirm: "button" },
      "@/components/ui/dialog": { ModalFrame: "div", ModalPanel: "section" },
      "./ui/modal-surface": { ModalHeader: ({ children }: { children: React.ReactNode }) => children },
      "@/features/personas/story-persona-picker": {
        StoryPersonaPicker: ({ onChange }: { onChange: (selection: PersonaSelection) => void }) =>
          createElement("button", { onClick: () => onChange({ kind: "player", id: "alice" }) }, "Choose Alice"),
      },
      "@/features/sessions/session-name-sync": {},
      "@/components/version-picker-modal": { soleCurrentLanguageVariant: () => mode === "language" ? variants[0] : null },
    };
    const require = createRequire(import.meta.url);
    const module = { exports: {} as { SessionPickerModal: ComponentType<SessionPickerModalProps> } };
    const source = readFileSync(new URL("./session-picker-modal.tsx", import.meta.url), "utf8").replaceAll("import.meta.env.VITE_API_URL", '""');
    new Function("require", "module", "exports", transform(source, { transforms: ["typescript", "jsx", "imports"], jsxRuntime: "automatic" }).code)(
      (id: string) => modules[id] ?? require(id), module, module.exports);
    const root = createRoot(dom.window.document.getElementById("root")!);
    const created: Array<{ id: string; persona?: PersonaSelection }> = [];
    const button = () => Array.from(dom.window.document.querySelectorAll("button")).find((el) => /header\.(newSession|startThisVersion)/.test(el.textContent ?? ""))!;
    const choose = (label: string) => Array.from(dom.window.document.querySelectorAll("button")).find((el) => el.textContent === label)!.click();
    try {
      await act(async () => root.render(createElement(module.exports.SessionPickerModal, {
        open: true, onClose() {}, onSelectSession() {}, onCreateSession: (id, persona) => created.push({ id, persona }),
        world: { id: "world", name: "World", languageGroupId: "group" }, variants: variants as SessionPickerModalProps["variants"],
      })));
      // Main opens the version picker for either multilingual or same-language variants.
      if (mode !== "single") await act(async () => button().click());
      await act(async () => choose("Choose Alice"));
      await act(async () => {
        store.setState({ savingSelection: true });
        button().click(); // Handler sees live store before disabled renders.
      });
      assert.equal(created.length, 0);
      assert.equal(button().disabled, true);
      await act(async () => store.setState({ savingSelection: false, selectionFailed: true }));
      assert.equal(button().disabled, true);
      assert.match(dom.window.document.body.textContent ?? "", /creationBlocked/);
      await act(async () => button().click());
      assert.equal(created.length, 0);
      await act(async () => store.setState({ selectionFailed: false }));
      assert.equal(button().disabled, false);
      await act(async () => button().click());
      assert.deepEqual(created, [{ id: "world", persona: { kind: "player", id: "alice" } }]);
      if (mode === "versions") {
        await act(async () => button().click());
        await act(async () => choose("Second"));
        await act(async () => button().click());
        assert.deepEqual(created[1], { id: "other", persona: undefined });
      }
    } finally {
      await act(async () => root.unmount());
      globalThis.fetch = originalFetch;
      dom.window.close();
      for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
    }
  });
}
