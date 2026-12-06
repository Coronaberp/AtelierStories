import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/ui";
import { useStoryNavigation } from "@/hooks/use-story-navigation";
import { useWorldsStore } from "@/stores/worlds";
import {
  usePlayWithLanguage,
  type PlayableWorld,
} from "@/hooks/use-play-with-language";
import { getLandingRoute } from "@/edition/routes";
import { ModalFrame, ModalPanel } from "@/components/ui/dialog";
import { SessionLibrary, type SavedSession } from "./session-library";
import { navigateFromSessionManager } from "./session-manager-navigation";

function OpenSessionManager({ close }: { close: () => void }) {
  const { t } = useTranslation("chat");
  const { t: common } = useTranslation("common");
  const [rows, setRows] = useState<SavedSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [request, setRequest] = useState(0);
  const [choose, setChoose] = useState(false);
  const story = useStoryNavigation();
  const navigate = useNavigate();
  const { handlePlay } = usePlayWithLanguage({ onNavigate: story });
  const reload = useCallback(() => setRequest((n) => n + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    fetch(`${import.meta.env.VITE_API_URL || ""}/api/sessions`, {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const { data } = await res.json();
        if (!controller.signal.aborted) setRows(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request]);
  const catalog = useWorldsStore((state) => state.worlds);
  const openSetup = (world: PlayableWorld) => {
    close();
    void handlePlay(world, null, true);
  };
  const choices = new Map<string, PlayableWorld>();
  if (choose) {
    for (const row of rows)
      choices.set(row.worldId, {
        id: row.worldId,
        name: row.worldName,
        thumbnailUrl: row.worldThumbnailUrl,
        languageGroupId: row.languageGroupId,
        language: row.worldLanguage,
      });
    for (const world of catalog) choices.set(world.id, world);
  }
  const start = (row?: SavedSession) => {
    if (!row) {
      setChoose(true);
      void useWorldsStore.getState().fetchWorlds();
      return;
    }
    openSetup({
      id: row.worldId,
      name: row.worldName,
      thumbnailUrl: row.worldThumbnailUrl,
      language: row.worldLanguage,
      languageGroupId: row.languageGroupId,
    });
  };
  if (choose)
    return (
      <ModalFrame onDismiss={() => setChoose(false)}>
        <ModalPanel
          aria-label={t("library.chooseWorld")}
          className="z-[90] sm:max-w-md"
          overlayClassName="z-[90]"
        >
          <h2 className="text-lg font-bold">{t("library.chooseWorld")}</h2>
          {[...choices.values()].map((world) => (
            <button
              key={world.id}
              className="sl-control justify-start text-left"
              onClick={() => openSetup(world)}
            >
              {world.name}
            </button>
          ))}
          <button
            className="sl-primary"
            onClick={() => {
              close();
              void navigate({ to: getLandingRoute() });
            }}
          >
            {t("library.browse")}
          </button>
          <button className="sl-control" onClick={() => setChoose(false)}>
            {common("action.cancel")}
          </button>
        </ModalPanel>
      </ModalFrame>
    );
  return (
    <SessionLibrary
      rows={rows}
      setRows={setRows}
      loading={loading}
      failed={failed}
      reload={reload}
      close={close}
      start={start}
      resume={(id) =>
        navigateFromSessionManager({ sessionId: id, navigate: story, close })
      }
    />
  );
}
export function SessionManagerModal() {
  const open = useUiStore((s) => s.sessionManagerOpen);
  const close = useUiStore((s) => s.closeSessionManager);
  return open ? <OpenSessionManager close={close} /> : null;
}
