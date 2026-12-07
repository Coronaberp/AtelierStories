import { BackButton } from "@/components/ui/back-button";
import { ModalHeader } from "./ui/modal-surface";
import { SessionLibrary, type SavedSession } from "@/features/sessions/session-library";
import { ModalFrame, ModalPanel } from "@/components/ui/dialog";
import { memo, useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  Loader2,
  Plus,
  X,
  Globe,
} from "lucide-react";
import type { LanguageVariant } from "@/lib/languages";
import { LANGUAGE_SHORT, variantRowLabels } from "@/lib/languages";
import { useSession } from "@/lib/auth-client";
import { getCachedSessions, setCachedSessions } from "@/lib/session-picker-cache";
import { StoryPersonaPicker } from "@/features/personas/story-persona-picker";
import type { PersonaSelection } from "@yumina/shared";
import { usePersonasStore } from "@/stores/personas";

const apiBase = import.meta.env.VITE_API_URL || "";

export interface SessionPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: (worldId: string, personaSelection?: PersonaSelection) => void;
  world: {
    id: string;
    name: string;
    languageGroupId?: string | null;
    language?: string | null;
  };
  variants: LanguageVariant[];
  creating?: boolean;
  startNew?: boolean;
}

function SessionPickerModalImpl({
  open,
  onClose,
  onSelectSession,
  onCreateSession,
  world,
  variants,
  creating,
  startNew = false,
}: SessionPickerModalProps) {
  const { t, i18n } = useTranslation(["chat", "common"]);
  const { t: tProfile } = useTranslation("profile");
  const contentRef = useRef<HTMLDivElement>(null);
  const [setup,setSetup] = useState(startNew);
  const [failed,setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const hasVariants = variants.length > 1;

  // The cached list is scoped to the signed-in user (see session-picker-cache):
  // the same tab can go sign-out → sign-in as another account without a
  // reload, and a save from the previous account 404s for this one.
  const { data: authSession } = useSession();
  const userId = authSession?.user?.id ?? null;

  const cacheKey =
    hasVariants && world.languageGroupId
      ? `group:${world.languageGroupId}`
      : `world:${world.id}`;

  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [showVersionPicker, setShowVersionPicker] = useState(false);
  const [newSessionVersionId, setNewSessionVersionId] = useState<string>(world.id);
  const [chosenPersona, setChosenPersona] = useState<{ worldId: string; selection: PersonaSelection } | null>(null);
  const pickerWorldId = showVersionPicker ? newSessionVersionId : world.id;
  const personaSelection = chosenPersona?.worldId === pickerWorldId ? chosenPersona.selection : undefined;
  const setPersonaSelection = useCallback((selection: PersonaSelection) => {
    setChosenPersona({ worldId: pickerWorldId, selection });
  }, [pickerWorldId]);
  const [showAllLanguages, setShowAllLanguages] = useState(false);
  const selectionBlocked = usePersonasStore((s) => s.savingSelection || s.selectionFailed);
  const selectionFailed = usePersonasStore((s) => s.selectionFailed);

  // Compare by base language so a Traditional (zh-Hant) UI still treats zh
  // variants as the "current language" — Traditional and Simplified share one
  // catalog, so a zh card is not a foreign-language variant to a zh-Hant reader.
  const uiLangBase = i18n.language.split("-")[0];
  const isCurrentLang = (v: { language: string | null }) =>
    (v.language ?? "").split("-")[0] === uiLangBase;
  const variantsInCurrentLanguage = variants.filter(isCurrentLang);
  const hasOtherLanguageVariants =
    hasVariants && variants.some((v) => !isCurrentLang(v));
  const rowLabels = variantRowLabels(variants);
  const displayedVariants =
    showAllLanguages || variantsInCurrentLanguage.length === 0
      ? variants
      : variantsInCurrentLanguage;

  const fetchSessions = useCallback(async (showSpinner = true) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setFailed(false);
    if (showSpinner) {
      setLoadingSessions(true);
    }
    try {
      const params = hasVariants && world.languageGroupId
        ? `languageGroupId=${encodeURIComponent(world.languageGroupId)}`
        : `worldId=${encodeURIComponent(world.id)}`;
      const res = await fetch(`${apiBase}/api/sessions?${params}`, {
        credentials: "include", signal: controller.signal,
      });
      if (!res.ok) throw new Error();
      const { data } = await res.json();
      if (controller.signal.aborted) return;
      const nextSessions = data ?? [];
      setCachedSessions(userId, cacheKey, nextSessions);
      setSessions(nextSessions);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setLoadingSessions(false);
    }
  }, [cacheKey, hasVariants, userId, world.id, world.languageGroupId]);

  useEffect(() => {
    if (open) {
      const cached = getCachedSessions<SavedSession>(userId, cacheKey);
      if (cached) {
        setSessions(cached);
        setLoadingSessions(false);
        void fetchSessions(false);
      } else {
        void fetchSessions(true);
      }
      setSetup(startNew);
      setShowVersionPicker(false);
      setNewSessionVersionId(world.id);
      setShowAllLanguages(false);
      setChosenPersona(null);
    }
    return () => request.current?.abort();
  }, [cacheKey, open, fetchSessions, userId, world.id, startNew]);



  const handleNewSessionClick = () => {
    if (usePersonasStore.getState().savingSelection || usePersonasStore.getState().selectionFailed) return;
    if (hasVariants) {
      setShowVersionPicker((prev) => {
        if (!prev) {
          setShowAllLanguages(false);
          const initialList =
            variantsInCurrentLanguage.length > 0 ? variantsInCurrentLanguage : variants;
          const entryMatch = initialList.find((v) => v.id === world.id);
          setNewSessionVersionId(entryMatch?.id ?? initialList[0]?.id ?? world.id);
        }
        return !prev;
      });
    } else {
      onCreateSession(world.id, personaSelection);
    }
  };

  if (!open) return null;
  if (!setup && (loadingSessions || failed || sessions.length > 0)) {
    return <SessionLibrary scope={world.name} close={onClose} rows={sessions} setRows={setSessions} loading={loadingSessions}
      failed={failed} reload={() => void fetchSessions()} start={row => {
        setSetup(true);
        if (row && hasVariants) {
          setNewSessionVersionId(row.worldId);
          setShowVersionPicker(true);
          setShowAllLanguages(true);
        }
      }} resume={onSelectSession} />;
  }

  return createPortal(
    <ModalFrame onDismiss={onClose}>
        <ModalPanel aria-label={t("header.newSession")} overlayClassName="z-[90]" className="flex flex-col gap-0 p-0 z-[90] max-w-[28rem]" ref={contentRef} tabIndex={-1} onEscapeKeyDown={event => { if (showVersionPicker || (setup && sessions.length)) { event.preventDefault(); if (showVersionPicker) setShowVersionPicker(false); else setSetup(false); } }}>
        <ModalHeader asChild><div data-vn-dialog-header="" className="flex items-center justify-between px-5 pb-4 pt-5">
          <div>
            <h2 data-vn-dialog-title="" className="text-lg font-semibold text-foreground">{t("header.newSession")}</h2>
            <p className="text-sm text-muted-foreground">{world.name}</p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={onClose}
              data-vn-dialog-close=""
              aria-label="Close"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/40 transition-colors hover:bg-white/5 hover:text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div></ModalHeader>

        <div className="mx-5 pb-4"><StoryPersonaPicker key={pickerWorldId} worldId={pickerWorldId} value={personaSelection} onChange={setPersonaSelection} disabled={!!creating} /></div>
        <div className="mx-5 h-px bg-white/[0.06]" />

        <div className="px-4 py-3.5">
          {setup && sessions.length > 0 && <BackButton type="button" className="mb-3" onClick={() => setSetup(false)}>{t("library.back")}</BackButton>}
          {/* Inline version picker — expands above the button */}
          {showVersionPicker && hasVariants && (
            <div className="mb-3 space-y-1">
              <div className="mb-2 flex items-center justify-between px-0.5">
                <p className="text-[11px] font-medium text-muted-foreground/50">
                  Select a version
                </p>
                {hasOtherLanguageVariants && (
                  <button
                    type="button"
                    onClick={() => setShowAllLanguages((prev) => !prev)}
                    title={t(
                      showAllLanguages
                        ? "header.showCurrentLanguage"
                        : "header.showAllLanguages"
                    )}
                    aria-label={t(
                      showAllLanguages
                        ? "header.showCurrentLanguage"
                        : "header.showAllLanguages"
                    )}
                    aria-pressed={showAllLanguages}
                    className={`flex h-5 w-5 items-center justify-center rounded-md transition-colors ${
                      showAllLanguages
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground/40 hover:bg-white/[0.04] hover:text-muted-foreground/70"
                    }`}
                  >
                    <Globe className="h-3 w-3" />
                  </button>
                )}
              </div>
              {displayedVariants.map((variant) => {
                const label = rowLabels.get(variant.id) ?? variant.name;
                const langShort = variant.language
                  ? (LANGUAGE_SHORT[variant.language] ?? null)
                  : null;
                const isSelected = variant.id === newSessionVersionId;

                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setNewSessionVersionId(variant.id)}
                    disabled={creating || selectionBlocked}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-all disabled:opacity-50 ${
                      isSelected
                        ? "border border-primary/20 bg-primary/[0.06] text-foreground"
                        : "border border-transparent text-muted-foreground/60 hover:border-white/[0.06] hover:bg-white/[0.02] hover:text-foreground"
                    }`}
                  >
                    <div
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        isSelected ? "border-primary" : "border-muted-foreground/30"
                      }`}
                    >
                      {isSelected && <div className="h-2 w-2 rounded-full bg-primary" />}
                    </div>
                    <span className="flex-1 font-medium">{label}</span>
                    {langShort && (
                      <span className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground/50">
                        {langShort}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            onClick={showVersionPicker ? () => {
              if (usePersonasStore.getState().savingSelection || usePersonasStore.getState().selectionFailed) return;
              setShowVersionPicker(false); onCreateSession(newSessionVersionId, personaSelection);
            } : handleNewSessionClick}
            disabled={creating || selectionBlocked}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary/90 px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {t("header.newSession")}
          </button>
          {selectionBlocked && <p role="status" className="mt-2 text-sm text-muted-foreground">{tProfile(selectionFailed ? "persona.session.creationBlocked" : "persona.session.waitSelection")}</p>}
        </div>
      </ModalPanel>
    </ModalFrame>,
    document.body
  );
}

export const SessionPickerModal = memo(SessionPickerModalImpl);
