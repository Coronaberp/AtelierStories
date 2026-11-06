import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { transform } from "sucrase";
import type { useUserAssetStore as Store, UserAsset } from "./user-assets";

function loadStore() {
  const errors: { message: string; action?: unknown }[] = [];
  const source = readFileSync(new URL("./user-assets.ts", import.meta.url), "utf8").replaceAll("import.meta.env.VITE_API_URL", '""');
  const module = { exports: {} as { useUserAssetStore: typeof Store } };
  const require = createRequire(import.meta.url);
  new Function("require", "module", "exports", transform(source, { transforms: ["typescript", "imports"] }).code)(
    (id: string) => {
      if (id === "@/lib/feedback") return { feedback: { error: (message: string, action?: unknown) => errors.push({ message, action }) } };
      if (id === "@/lib/i18n") return { default: { t: (_key: string, opts: Record<string, string>) => opts.defaultValue!.replace("{{name}}", opts.name ?? "") }, __esModule: true };
      if (id === "@/lib/asset-upload") return {};
      return require(id);
    }, module, module.exports,
  );
  const store = module.exports.useUserAssetStore;
  store.setState({ assets: [{ id: "asset", sizeBytes: 100, folderId: "folder" }] as UserAsset[], total: 1, storage: { used: 100, limit: 1000 } });
  return { store, errors };
}

for (const [code, reason, message] of [
  ["ASSET_VERSIONED", undefined, /saved card history/i],
  ["ASSET_IN_USE", undefined, /cover of “My card”/i],
  ["ASSET_IN_USE", "content", /“My card” still uses this file/i],
] as const) {
  test(`${code}/${reason ?? "cover"} explains blocked deletion without a futile retry`, async () => {
    const { store, errors } = loadStore();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => Response.json({ code, reason, worlds: [{ name: "My card" }] }, { status: 409 });
    try {
      assert.equal(await store.getState().deleteAsset("asset"), false);
      assert.equal(store.getState().assets.length, 1);
      assert.equal(store.getState().total, 1);
      assert.equal(store.getState().storage.used, 100);
      assert.equal(errors.length, 1);
      assert.match(errors[0]!.message, message);
      assert.equal(errors[0]!.action, undefined);
    } finally { globalThis.fetch = originalFetch; }
  });
}

for (const outcome of ["success", "http", "network", "malformed-conflict"] as const) {
  test(`asset deletion reports ${outcome} and only removes confirmed deletions`, async () => {
    const { store, errors } = loadStore();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "/api/user-assets/asset");
      assert.equal(init?.method, "DELETE");
      assert.equal(init?.credentials, "include");
      if (outcome === "network") throw new Error("offline");
      if (outcome === "malformed-conflict") return new Response("not json", { status: 409 });
      return Response.json({}, { status: outcome === "success" ? 200 : 403 });
    };
    try {
      assert.equal(await store.getState().deleteAsset("asset"), outcome === "success");
      assert.equal(store.getState().assets.length, outcome === "success" ? 0 : 1);
      assert.equal(store.getState().storage.used, outcome === "success" ? 0 : 100);
      assert.equal(store.getState().total, outcome === "success" ? 0 : 1);
      assert.equal(errors.length, outcome === "success" ? 0 : 1);
      if (outcome !== "success") assert.ok(errors[0]!.action);
    } finally { globalThis.fetch = originalFetch; }
  });
}

test("duplicate confirmed deletions cannot decrement counts or storage twice", async () => {
  const { store } = loadStore();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({});
  try {
    await Promise.all([store.getState().deleteAsset("asset"), store.getState().deleteAsset("asset")]);
    assert.equal(store.getState().total, 0);
    assert.equal(store.getState().storage.used, 0);
    assert.deepEqual(store.getState().assets, []);
  } finally { globalThis.fetch = originalFetch; }
});
