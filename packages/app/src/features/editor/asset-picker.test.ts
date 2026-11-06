import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { transform } from "sucrase";
import type { AssetPicker as Picker } from "./asset-picker";
import type { ImageImportContext } from "@/components/image-import-dialog";

async function fixture(run: (context: {
  events: string[];
  render: (worldId?: string) => Promise<void>;
  clickAsset: () => Promise<void>;
  importImage: () => Promise<void>;
  close: () => Promise<void>;
  signal: AbortSignal;
  globalQueries: unknown[];
}) => Promise<void>) {
  const dom = new JSDOM('<div id="root"></div>');
  const globals = { window: dom.window, document: dom.window.document, Node: dom.window.Node, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
  const originalFetch = globalThis.fetch;
  const events: string[] = [];
  const globalQueries: unknown[] = [];
  const asset = { id: "personal", type: "image", filename: "cover.png", url: "/cdn/personal" };
  const worldState = { assets: [], fetchAssets: async () => {}, uploadAsset: async () => { throw new Error("Must use personal uploads"); } };
  const personalState = { assets: [asset], fetchAssets: async (query: unknown) => { globalQueries.push(query); }, uploadAsset: async (...args: unknown[]) => {
    events.push("upload");
    assert.equal((args[0] as File).name, "cover.png");
    assert.equal(args[1], "image");
    assert.equal(args[2], undefined);
    const options = args[3] as { signal: AbortSignal; silent: boolean; onProgress: unknown };
    assert.equal(options.silent, true);
    assert.equal(options.signal.aborted, false);
    assert.equal(typeof options.onProgress, "function");
    return asset;
  } };
  let imageProps: { onImport: (files: File[], context: ImageImportContext) => Promise<void> } | undefined;
  const source = readFileSync(new URL("./asset-picker.tsx", import.meta.url), "utf8").replaceAll("import.meta.env.VITE_API_URL", '""');
  const module = { exports: {} as { AssetPicker: typeof Picker } };
  const require = createRequire(import.meta.url);
  new Function("require", "module", "exports", transform(source, { transforms: ["typescript", "jsx", "imports"], jsxRuntime: "automatic" }).code)(
    (id: string) => {
      if (id === "@/stores/assets") return { useAssetStore: () => worldState };
      if (id === "@/stores/user-assets") return { useUserAssetStore: () => personalState };
      if (id === "@/lib/auth-client") return { useSession: () => ({ data: { user: { id: "account" } } }) };
      if (id === "@/lib/utils") return { cn: (...values: string[]) => values.join(" ") };
      if (id === "@/lib/asset-upload") return { getUploadMetadata: () => ({ type: "image" }) };
      if (id === "@/lib/asset-url") return { cardImageUrl: (url: string) => url };
      if (id === "@/lib/feedback") return { feedback: { error: () => events.push("error") } };
      if (id === "@/components/image-import-dialog") return { ImageImportDialog: (props: typeof imageProps) => { imageProps = props; return null; } };
      if (id === "react-i18next") return { useTranslation: () => ({ t: (key: string) => key }) };
      return require(id);
    }, module, module.exports,
  );
  const root = createRoot(dom.window.document.getElementById("root")!);
  const controller = new AbortController();
  const file = new File(["image"], "cover.png", { type: "image/png" });
  const render = async (worldId = "world") => { await act(async () => root.render(createElement(module.exports.AssetPicker, { worldId, filterType: "image", onClose: () => events.push("close"), onSelect: ref => events.push(ref) }))); };
  try {
    await render();
    await run({ events, render, globalQueries, signal: controller.signal,
      clickAsset: async () => { await act(async () => { dom.window.document.querySelector<HTMLImageElement>('img[alt="cover.png"]')!.closest("button")!.click(); }); },
      importImage: async () => {
        await act(async () => { [...dom.window.document.querySelectorAll("button")].find(button => button.textContent?.includes("Upload"))!.click(); });
        await act(async () => imageProps!.onImport([file], { signal: controller.signal, onProgress() {} } as ImageImportContext));
      },
      close: async () => { await act(async () => { dom.window.document.querySelector<HTMLButtonElement>("button")!.click(); }); },
    });
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    dom.window.close();
  }
}

for (const linkSucceeds of [true, false]) {
  test(`personal image uploads ${linkSucceeds ? "link before selection" : "remain unselected when linking fails"}`, async () => fixture(async ({ events, importImage, globalQueries }) => {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "/api/worlds/world/asset-refs");
      assert.equal(init?.method, "POST");
      assert.deepEqual(JSON.parse(init!.body as string), { assetId: "personal" });
      events.push("link");
      return Response.json({}, { status: linkSucceeds ? 201 : 500 });
    };
    assert.deepEqual(globalQueries[0], { page: 1, type: "image" });
    if (linkSucceeds) await importImage();
    else await assert.rejects(importImage(), /imageImport.failed/);
    assert.deepEqual(events, linkSucceeds ? ["upload", "link", "@asset:personal"] : ["upload", "link", "error"]);
  }));
}

test("existing personal assets are never selected after a failed link and can be retried", async () => fixture(async ({ events, clickAsset }) => {
  globalThis.fetch = async () => Response.json({}, { status: 500 });
  await clickAsset();
  assert.deepEqual(events, ["error"]);
  globalThis.fetch = async () => Response.json({});
  await clickAsset();
  assert.deepEqual(events, ["error", "@asset:personal"]);
}));

for (const action of ["close", "switch-world"] as const) {
  test(`a late personal link cannot select after ${action}`, async () => fixture(async ({ events, clickAsset, close, render }) => {
    let complete!: (response: Response) => void;
    let requestSignal: AbortSignal | undefined;
    globalThis.fetch = async (_url, init) => { requestSignal = init?.signal as AbortSignal; return new Promise(resolve => { complete = resolve; }); };
    await clickAsset();
    if (action === "close") await close();
    else await render("other-world");
    assert.equal(requestSignal?.aborted, true);
    await act(async () => { complete(Response.json({})); });
    assert.deepEqual(events, action === "close" ? ["close"] : []);
  }));
}
