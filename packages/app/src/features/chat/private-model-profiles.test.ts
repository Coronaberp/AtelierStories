import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { activatePrivateStoryProfile, combinePrivateProfileModels, loadPrivateModelProfiles, loadPrivateProfileModels } from "./private-model-profiles";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test("compatible connections retain distinct identities even when they offer the same model", async () => {
  const requests: Array<{ url: string; method: string }> = [];
  globalThis.fetch = (async (input, init) => {
    requests.push({ url: String(input), method: init?.method ?? "GET" });
    return Response.json({ data: [
      { id: "one", provider: "custom", label: "First API", metadata: { models: ["shared-model", "shared-model"] } },
      { id: "two", provider: "custom", label: "Second API", metadata: { models: ["shared-model"] } },
      { id: "three", provider: "openai", label: "OpenAI key", metadata: { defaultModel: "gpt-4o" } },
    ] });
  }) as typeof fetch;
  const profiles = await loadPrivateModelProfiles();
  assert.deepEqual(profiles.map((profile) => profile.label), ["First API", "Second API", "OpenAI key"]);
  const combined = combinePrivateProfileModels(profiles, "one", [
    { id: "custom/shared-model", name: "Live model", provider: "Custom", contextLength: 0, isCurated: false },
    { id: "local/qwen", name: "Local", provider: "Ollama", contextLength: 0, isCurated: false },
  ], { profilesResolved: true });
  assert.deepEqual(combined.filter((model) => model.id === "custom/shared-model").map((model) => model.profileId), ["one", "two"]);
  assert.equal(combined.find((model) => model.profileId === "one")?.name, "Live model");
  assert.equal(combined.find((model) => model.id === "local/qwen")?.profileId, undefined);
  assert.ok(combined.some((model) => model.id === "openai/gpt-4o" && model.profileId === "three"));
  const noActive = combinePrivateProfileModels(profiles, null, [
    { id: "custom/shared-model", name: "Ambiguous fallback", provider: "Custom", contextLength: 0, isCurated: false },
    { id: "custom/admin", name: "Inherited default", provider: "Custom", contextLength: 0, isCurated: false },
  ], { inheritedModelId: "custom/admin", profilesResolved: true });
  assert.equal(noActive.filter((model) => model.id === "custom/shared-model").length, 2, "merged fallback cannot add an unscoped row");
  assert.equal(noActive.find((model) => model.id === "custom/admin")?.profileId, undefined);
  assert.deepEqual(requests.map((request) => request.method), ["GET"], "browsing never changes the active connection");
});

test("unresolved or failed profile discovery cannot expose ambiguous fallback models", () => {
  const models = [
    { id: "custom/shared", name: "Shared", provider: "Custom", contextLength: 0, isCurated: false },
    { id: "custom/admin", name: "Default", provider: "Custom", contextLength: 0, isCurated: false },
    { id: "local/qwen", name: "Local", provider: "Ollama", contextLength: 0, isCurated: false },
  ];
  for (const activeId of [null, "possibly-stale-key"]) {
    const unresolved = combinePrivateProfileModels([], activeId, models, { inheritedModelId: "custom/admin", profilesResolved: false });
    assert.deepEqual(unresolved.map((model) => model.id), ["custom/admin", "local/qwen"]);
  }
  const resolvedEmpty = combinePrivateProfileModels([], null, models, { profilesResolved: true });
  assert.deepEqual(resolvedEmpty.map((model) => model.id), ["custom/shared", "custom/admin", "local/qwen"]);
});

test("loading a connection's models does not select it", async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  globalThis.fetch = (async (input, init) => {
    calls.push({ url: String(input), method: init?.method });
    return Response.json({ data: { ok: true, models: ["vendor/model"] } });
  }) as typeof fetch;
  const models = await loadPrivateProfileModels({ id: "one/two", label: "Compatible", provider: "custom", models: [] });
  assert.equal(models[0]?.id, "custom/vendor/model");
  assert.equal(calls[0]?.url, "/api/keys/one%2Ftwo/list-models?refresh=auto");
  assert.equal(calls[0]?.method, "POST");
});

test("switching requires a confirmed server response for the intended SFW profile", async () => {
  const calls: Array<{ method?: string; body?: unknown }> = [];
  globalThis.fetch = (async (_input, init) => {
    calls.push({ method: init?.method, body: JSON.parse(String(init?.body)) });
    return Response.json({ data: { sfwApiKeyId: "chosen", nsfwApiKeyId: "untouched" } });
  }) as typeof fetch;
  await activatePrivateStoryProfile("chosen");
  assert.deepEqual(calls, [{ method: "PATCH", body: { sfwApiKeyId: "chosen" } }]);
  await assert.rejects(() => activatePrivateStoryProfile("different"));
});
