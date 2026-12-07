import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { DEFAULT_CHAT_ROOT, type WorldDefinition, type WorldEntry } from "@yumina/engine";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSandbox } from "@/features/sandbox/use-sandbox";
import { bundleTSX } from "@/features/studio/lib/tsx-bundler";
import { absoluteImageUrl } from "@/lib/asset-url";
import { readPlayerPresentation, type PersonaProfile } from "@/lib/persona-profile";
import { useChatStore } from "@/stores/chat";
import { useEditorStore } from "@/stores/editor";
import { usePersonasStore } from "@/stores/personas";
import { FONT_SIZE_SCALE, useUiStore } from "@/stores/ui";
import type { PersonaSprites } from "@yumina/shared";
import { projectGreetingPreview } from "./greeting-preview-data";
import type { OpeningPreviewEdge } from "../../../../sandbox/protocol";

const apiBase = import.meta.env.VITE_API_URL || "";
const defaultRoot = { entryFile: "index.tsx", files: { "index.tsx": DEFAULT_CHAT_ROOT } };

export interface GreetingPreviewSnapshot {
  world: WorldDefinition;
  greeting: WorldEntry;
}

export interface GreetingPreviewControls {
  scrollTo: (edge: OpeningPreviewEdge) => void;
}

function useOpeningPlayer(world: WorldDefinition) {
  const worldId = useEditorStore(state => state.serverWorldId);
  const playtest = useChatStore(({ session }) => worldId && session?.worldId === worldId
    && "ephemeral" in session && session.ephemeral ? session : null);
  const personas = usePersonasStore(state => state.personas);
  const [scene, setScene] = useState<{ worldId: string; personaId: string | null; personaName: string | null } | null>(null);

  useEffect(() => { void usePersonasStore.getState().fetchPersonas(); }, []);
  useEffect(() => {
    if (!worldId) return;
    const controller = new AbortController();
    void fetch(`${apiBase}/api/personas/story-version/${encodeURIComponent(worldId)}`, {
      credentials: "include",
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) return;
      const { data } = await response.json();
      if (!controller.signal.aborted) {
        setScene({ worldId, personaId: data.personaId ?? null, personaName: data.personaName ?? null });
      }
    }).catch(() => { /* An unavailable scene lookup falls back to the account persona. */ });
    return () => controller.abort();
  }, [worldId]);

  const scenePersona = scene?.worldId === worldId ? scene : null;
  const selected = scenePersona?.personaId
    ? personas.find(persona => persona.id === scenePersona.personaId)
    : personas.find(persona => persona.isActive && !persona.sceneScoped);
  const choice = playtest?.sessionPersona?.selection;
  const startingStats = choice?.kind === "preset"
    ? world.personaPresets?.find(preset => preset.id === choice.id)?.startingStats
    : undefined;
  const fallbackName = worldId ? "Player" : world.settings.playerName || "Player";
  return useMemo(() => {
    const source = playtest ? playtest.sessionPersona?.persona : selected;
    const user = playtest ? readPlayerPresentation(playtest, fallbackName) : {
      name: selected?.name || scenePersona?.personaName || fallbackName,
      avatar: selected?.avatarUrl ?? null,
      sprites: selected?.sprites,
    };
    const sprites = user.sprites && Object.fromEntries(Object.entries(user.sprites)
      .map(([expression, ref]) => [expression, absoluteImageUrl(ref)])
      .filter(([, url]) => typeof url === "string"));
    const profile: PersonaProfile | null = !playtest || source ? {
      name: user.name,
      appearance: source?.appearance ?? "",
      personality: source?.personality ?? "",
      backstory: source?.backstory ?? "",
      entries: source?.entries,
    } : null;
    return {
      worldId: worldId ?? world.id,
      user: { name: user.name, avatar: absoluteImageUrl(user.avatar),
        ...(sprites && Object.keys(sprites).length ? { sprites: sprites as PersonaSprites } : {}) },
      profile,
      startingStats,
    };
  }, [playtest, selected, scenePersona, fallbackName, startingStats, worldId, world.id]);
}

export function GreetingChatFrame({ world, greeting, controlsRef }: GreetingPreviewSnapshot & {
  controlsRef?: Ref<GreetingPreviewControls | null>;
}) {
  const { t, i18n } = useTranslation("editor");
  const [runtimeError, setRuntimeError] = useState("");
  const language = i18n.resolvedLanguage || i18n.language || "en";
  const zoom = useUiStore(state => FONT_SIZE_SCALE[state.fontSize ?? "default"]);
  const player = useOpeningPlayer(world);
  const input = world.rootComponent ?? defaultRoot;
  const compiled = useMemo(() => bundleTSX(input), [input]);
  const sample = useMemo(() => projectGreetingPreview(world, greeting, player.user.name, player.profile, player.startingStats),
    [world, greeting, player]);
  const channelVersion = useRef(0);
  const { installRoot, pushChannel, setMediaSuspended, scrollOpeningPreview, iframeRefCallback, sandboxUrl, rendered, assetError } = useSandbox({
    onApiCall: method => {
      if (method === "getPersonaProfile") return player.profile;
      throw new Error("This greeting preview is read-only.");
    },
    onStreamCall: (_method, _args, callbacks) => callbacks.onError("Generation is unavailable in this greeting preview."),
    onError: setRuntimeError,
  });
  useEffect(() => {
    setRuntimeError("");
    installRoot(input.entryFile, input.files, compiled.code ?? undefined, compiled.error ?? undefined, "guest-preview");
    setMediaSuspended(true);
  }, [input, compiled, installRoot, setMediaSuspended]);
  useEffect(() => {
    const version = ++channelVersion.current;
    pushChannel("variables", {
      variables: sample.state.variables, globalVariables: sample.state.variables, variableIdsByName: sample.variableIdsByName,
    }, version);
    pushChannel("messages", { messages: sample.messages }, version);
    pushChannel("streaming", { isStreaming: false, content: "", reasoning: "", bg: null }, version);
    pushChannel("session", {
      worldId: player.worldId, worldName: world.name, worldCover: absoluteImageUrl(world.avatar), sessionId: "", currentUser: null,
      user: player.user,
      entries: sample.entries, loreUiBindings: world.loreUiBindings ?? [], worldbooks: world.worldbooks ?? [],
    }, version);
    pushChannel("ui", {
      pendingChoices: sample.pendingChoices, error: null, readOnly: true, openingPreview: true,
      checkpoints: [], greetingContent: sample.greetingContent,
      selectedModel: "", userPlan: "", memorySummaryEnabled: false, installedExtensions: [],
      preferredProvider: "official", localBridge: null, mixMode: false, modelPool: [],
      hasEarlierMessages: false, isLoadingEarlier: false, bgmVolume: 0, sfxVolume: 0,
      language, balance: null, mode: "guest-preview",
      capabilities: { canSendMessage: false, canPersistSession: false, canUseSessionApis: false, requiresAuth: false },
      composerSendKey: "enter", uiFontScale: zoom,
      sendFailureNonce: 0, storyProgress: sample.state.story ?? { status: "playing" }, isCompletingEnding: false, endingError: null,
    }, version);
  }, [sample, world, player, language, zoom, pushChannel]);
  const error = compiled.error || runtimeError;
  const canScroll = rendered && !error && !assetError;
  useImperativeHandle<GreetingPreviewControls | null, GreetingPreviewControls | null>(
    controlsRef,
    () => canScroll ? { scrollTo: scrollOpeningPreview } : null,
    [canScroll, scrollOpeningPreview],
  );
  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
    {error && <p role="alert" className="shrink-0 p-4 text-sm text-destructive">{t("firstMessage.previewError")}</p>}
    {!error && assetError && <p role="alert" className="shrink-0 p-4 text-sm text-destructive">{t("firstMessage.previewAssetError")}</p>}
    {!error && !assetError && !rendered && <p role="status" className="shrink-0 p-4 text-sm text-muted-foreground">{t("firstMessage.previewLoading")}</p>}
    <iframe ref={iframeRefCallback} src={sandboxUrl} title="Greeting chat preview" sandbox="allow-scripts"
      className={`min-h-0 w-full flex-1 border-0 ${error ? "hidden" : ""}`} />
  </div>;
}

export function GreetingPreviewModal({ snapshot, onClose }: { snapshot: GreetingPreviewSnapshot; onClose: () => void }) {
  const { t } = useTranslation("editor");
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent mobileSheet className="flex h-[min(85dvh,760px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle>{t("firstMessage.previewTitle")}</DialogTitle>
      </DialogHeader>
      <div className="shrink-0 border-b border-border px-4 py-3">
        <p className="text-sm font-medium text-foreground">{snapshot.greeting.name}</p>
        <DialogDescription>{t("firstMessage.previewDescription")}</DialogDescription>
      </div>
      {snapshot.greeting.content.trim() ? <GreetingChatFrame {...snapshot} />
        : <p className="py-10 text-center text-sm text-muted-foreground">{t("firstMessage.previewEmpty")}</p>}
    </DialogContent>
  </Dialog>;
}
