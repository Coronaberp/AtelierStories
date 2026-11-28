import { IMAGE_MODEL_CAPABILITIES } from "@yumina/shared";
import { composeSelectedModelId } from "@/lib/model-id";
import type { ModelInfo } from "@/stores/models";

/** Public profile metadata only: credentials stay on the server. */
export interface PrivateModelProfile {
  id: string;
  label: string;
  provider: string;
  models: ModelInfo[];
}

export type ProfileModel = ModelInfo & { profileId?: string; profileLabel?: string };

function modelsForProfile(provider: string, raw: unknown[]): ModelInfo[] {
  const seen = new Set<string>();
  const display = ({ custom: "Custom", openai: "OpenAI", anthropic: "Anthropic", google: "Google", openrouter: "OpenRouter", ollama: "Ollama" } as Record<string, string>)[provider] ?? provider;
  return raw.flatMap((value) => {
    if (typeof value !== "string") return [];
    const id = composeSelectedModelId(provider, value);
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name: value.trim(), provider: display, contextLength: 0, isCurated: false,
      supportsImages: provider === "custom" || provider === "ollama" ? undefined : IMAGE_MODEL_CAPABILITIES[id] }];
  });
}

export async function loadPrivateModelProfiles(apiBase = ""): Promise<PrivateModelProfile[]> {
  const response = await fetch(`${apiBase}/api/keys`, { credentials: "include" });
  if (!response.ok) throw new Error("Could not load API connections");
  const body = await response.json();
  if (!Array.isArray(body?.data)) throw new Error("Invalid API connections response");
  return body.data.flatMap((item: Record<string, unknown>) => {
    if (!item || typeof item.id !== "string" || typeof item.provider !== "string") return [];
    const metadata = item.metadata && typeof item.metadata === "object" ? item.metadata as Record<string, unknown> : {};
    const raw = [...(Array.isArray(metadata.models) ? metadata.models : []), metadata.defaultModel];
    return [{ id: item.id, label: typeof item.label === "string" && item.label.trim() ? item.label.trim() : item.provider,
      provider: item.provider, models: modelsForProfile(item.provider, raw) }];
  });
}

/** Load a profile on demand when it has no saved catalog, without selecting it. */
export async function loadPrivateProfileModels(profile: PrivateModelProfile, apiBase = ""): Promise<ModelInfo[]> {
  const response = await fetch(`${apiBase}/api/keys/${encodeURIComponent(profile.id)}/list-models?refresh=auto`, {
    method: "POST", credentials: "include", signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.data?.ok || !Array.isArray(body.data.models)) throw new Error("Could not load connection models");
  return modelsForProfile(profile.provider, body.data.models);
}

/** Keep the active catalog live; retain a profile id for identical model ids on different APIs. */
export function combinePrivateProfileModels(
  profiles: PrivateModelProfile[], activeId: string | null, activeModels: ModelInfo[],
  { inheritedModelId, profilesResolved }: { inheritedModelId?: string | null; profilesResolved: boolean },
): ProfileModel[] {
  const localModels = activeModels.filter((model) => model.id.startsWith("local/"));
  const connectedModels = activeModels.filter((model) => !model.id.startsWith("local/"));
  // Until the profile list is known, even an apparently active catalog can be
  // a merged fallback for a missing key. Only the server-locked default is
  // unambiguous; keep local models independent of the API connection.
  if (!profilesResolved) return [...connectedModels.filter((model) => model.id === inheritedModelId), ...localModels];
  const combined = profiles.flatMap((profile) => {
    const models = profile.id === activeId && connectedModels.length ? connectedModels : profile.models;
    return models.map((model) => ({ ...model, profileId: profile.id, profileLabel: profile.label }));
  });
  if (profiles.some((profile) => profile.id === activeId)) return [...combined, ...localModels];
  // With no active profile the store may contain a merged fallback catalog.
  // Do not offer those unscoped rows: a custom/model id alone cannot say which
  // endpoint to use. A known inherited admin default is safe to keep.
  const unscoped = profiles.length ? connectedModels.filter((model) => model.id === inheritedModelId) : connectedModels;
  return [...unscoped, ...combined, ...localModels];
}

/** The model's id is not enough to distinguish two OpenAI-compatible endpoints. */
export async function activatePrivateStoryProfile(id: string, apiBase = ""): Promise<void> {
  const response = await fetch(`${apiBase}/api/keys/content-endpoints`, {
    method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sfwApiKeyId: id }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.data?.sfwApiKeyId !== id) throw new Error("Could not switch API connection");
}
