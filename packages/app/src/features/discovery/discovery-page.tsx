import { CardFormatTitle } from "@/components/card-format-title";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, BookOpen, Compass, LoaderCircle, Play, RotateCcw, Upload } from "lucide-react";
import { CroppedImage } from "@/lib/cover-crop";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { usePlayWithLanguage } from "@/hooks/use-play-with-language";
import { recordWorldHistoryClick } from "@/lib/history-clicks";
import { captureStoryReturnContext } from "@/lib/story-return";
import { Select } from "@/components/ui/select";
import { useIsLocalEdition } from "@/edition/edition";
import { useDiscoverySearchStore } from "@/stores/discovery-search";
import { useUserProfileStore } from "@/stores/user-profile";
import { useWorldsStore, type WorldItem } from "@/stores/worlds";
import { PublishWorldDialog } from "./publish-world-dialog";
import "./discovery-page.css";

type Sort = "recent" | "popular";

function updatedTime(world: WorldItem): number {
  return Date.parse(world.updatedAt) || 0;
}

function descriptionPreview(description: string | null): string {
  if (!description) return "";
  return description
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/[#*_`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function WorldCover({ world, className, eager = false }: { world: WorldItem; className: string; eager?: boolean }) {
  if (!world.thumbnailUrl) {
    return (
      <div className={`${className} discovery-cover-fallback`} aria-hidden="true">
        <span className="discovery-cover-fallback__orbit" />
        <BookOpen size={42} strokeWidth={1.2} />
      </div>
    );
  }
  return (
    <CroppedImage
      src={world.thumbnailUrl}
      alt={world.name}
      crop={world.coverCrop}
      className={`${className}${world.blurCover ? " discovery-cover--blur" : ""}`}
      width={eager ? 640 : 480}
      loading={eager ? "eager" : "lazy"}
      placeholder
    />
  );
}

function WorldCard({ world, onOpen }: { world: WorldItem; onOpen: (world: WorldItem) => void }) {
  const { t } = useTranslation("discovery");
  const preview = descriptionPreview(world.description);
  return (
    <button type="button" className="discovery-world" onClick={() => onOpen(world)} aria-label={`${t("view")}: ${world.name}`}>
      <span className="discovery-world__cover-frame">
        <WorldCover world={world} className="discovery-world__cover" />
        <span className="discovery-world__open" aria-hidden="true"><ArrowUpRight size={20} /></span>
      </span>
      <span className="discovery-world__details">
        {world.tags?.[0] && <span className="discovery-world__tag">{world.tags[0]}</span>}
        <span className="discovery-world__name"><CardFormatTitle name={world.name} /></span>
        {preview && <span className="discovery-world__description">{preview}</span>}
        {world.creatorName && <span className="discovery-world__creator">{t("byCreator", { name: world.creatorName })}</span>}
      </span>
    </button>
  );
}

export function DiscoveryPage() {
  const { t } = useTranslation("discovery");
  const navigate = useNavigate();
  const { isAuthenticated, isPending, requireAuth, session } = useAuthGuard();
  const isLocalEdition = useIsLocalEdition();
  const userId = session?.user?.id ?? "";
  const worlds = useWorldsStore((state) => state.worlds);
  const loading = useWorldsStore((state) => state.loading);
  const error = useWorldsStore((state) => state.error);
  const lastFetchedAt = useWorldsStore((state) => state.lastFetchedAt);
  const fetchWorlds = useWorldsStore((state) => state.fetchWorlds);
  const invalidateWorlds = useWorldsStore((state) => state.invalidate);
  const query = useDiscoverySearchStore((state) => state.query);
  const setQuery = useDiscoverySearchStore((state) => state.setQuery);
  const showSensitive = useUserProfileStore((state) => {
    const preferences = state.profile?.preferences;
    const level = preferences?.contentLevel as string | undefined;
    return level === "sensitive" || level === "r18" || level === "r18g" || (!level && preferences?.showNsfw === true);
  });
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("recent");
  const [publishOpen, setPublishOpen] = useState(false);

  useEffect(() => {
    if (isAuthenticated) void fetchWorlds();
  }, [fetchWorlds, isAuthenticated]);

  const availableWorlds = useMemo(
    () => worlds.filter((world) => world.isPublished === true && world.status === "published" && world.visibility === "public" && (!world.isNsfw || showSensitive)),
    [worlds, showSensitive],
  );
  const ownedWorlds = useMemo(() => worlds.filter((world) => world.creatorId === userId && !!userId), [worlds, userId]);
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const world of availableWorlds) {
      for (const value of new Set(world.tags ?? [])) {
        const trimmed = value.trim();
        if (trimmed) counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
      }
    }
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([value]) => value);
  }, [availableWorlds]);

  const featured = useMemo(() => {
    const recent = [...availableWorlds].sort((a, b) => updatedTime(b) - updatedTime(a));
    return recent.find((world) => world.thumbnailUrl) ?? recent[0];
  }, [availableWorlds]);

  const results = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const matches = availableWorlds.filter((world) => {
      if (tag && !world.tags?.includes(tag)) return false;
      if (!needle) return true;
      return [world.name, world.description, world.creatorName, ...(world.tags ?? [])]
        .some((value) => value?.toLocaleLowerCase().includes(needle));
    });
    return matches.sort((a, b) => sort === "popular"
      ? (b.downloadCount ?? 0) - (a.downloadCount ?? 0) || updatedTime(b) - updatedTime(a)
      : updatedTime(b) - updatedTime(a));
  }, [availableWorlds, query, sort, tag]);

  const { handlePlay, loading: playLoading } = usePlayWithLanguage({
    onNavigate: (sessionId, returnContext) => navigate({
      to: "/app/chat/$sessionId",
      params: { sessionId },
      search: { moderationGroupKey: undefined, ...returnContext },
    }),
    historySource: "discovery",
    historyInteraction: "play-click",
  });

  function openWorld(world: WorldItem) {
    recordWorldHistoryClick({
      worldId: world.id,
      worldName: world.name,
      worldThumbnailUrl: world.thumbnailUrl,
      source: "discovery",
      interaction: "card-click",
    });
    const returnContext = captureStoryReturnContext();
    void navigate({
      to: "/app/library",
      search: { worldId: world.id, view: undefined, assetId: undefined, ...returnContext },
    });
  }

  function clearFilters() {
    setQuery("");
    setTag(null);
  }

  const showFeatured = featured && !query.trim() && !tag;
  const waitingForWorlds = isPending || (isAuthenticated && lastFetchedAt === null && !error) || (loading && worlds.length === 0);

  return (
    <div className="hub-page-root discovery-page">
      <div className="hub-layout-scroll discovery-scroll" data-scroll-restoration-id="hub-main">
        <div className="hub-container discovery-content">
          <header className="discovery-intro">
            <span className="discovery-intro__mark" aria-hidden="true"><Compass size={21} strokeWidth={1.5} /></span>
            <div className="discovery-intro__copy">
              <h1>{t("pageTitle")}</h1>
              <p>{t("intro")}</p>
            </div>
            {isLocalEdition && isAuthenticated && <button type="button" className="discovery-button discovery-button--quiet discovery-intro__publish" onClick={() => setPublishOpen(true)}><Upload size={16} />{t("publishAction")}</button>}
          </header>

          {waitingForWorlds ? (
            <div className="discovery-state" role="status"><LoaderCircle className="discovery-spin" size={26} /><p>{t("loading")}</p></div>
          ) : !isAuthenticated ? (
            <div className="discovery-state">
              <BookOpen size={38} strokeWidth={1.3} />
              <h2>{t("signInTitle")}</h2>
              <p>{t("signInDescription")}</p>
              <button type="button" className="discovery-button discovery-button--primary" onClick={() => requireAuth("use this feature")}>{t("signIn")}</button>
            </div>
          ) : error && availableWorlds.length === 0 ? (
            <div className="discovery-state" role="alert">
              <BookOpen size={38} strokeWidth={1.3} />
              <h2>{t("errorTitle")}</h2>
              <p>{t("errorDescription")}</p>
              <button type="button" className="discovery-button discovery-button--primary" onClick={invalidateWorlds}><RotateCcw size={17} />{t("retry")}</button>
            </div>
          ) : availableWorlds.length === 0 ? (
            <div className="discovery-state discovery-state--empty">
              <BookOpen size={38} strokeWidth={1.3} />
              <h2>{t("publicOnlyEmptyTitle")}</h2>
              <p>{t("publicOnlyEmptyDescription")}</p>
              {isLocalEdition && ownedWorlds.length > 0
                ? <button type="button" className="discovery-button discovery-button--primary" onClick={() => setPublishOpen(true)}>{t("publishAction")}</button>
                : <button type="button" className="discovery-button discovery-button--primary" onClick={() => navigate({ to: "/app/worlds/create" })}>{t("createWorld")}</button>}
            </div>
          ) : (
            <>
              {showFeatured && (
                <section className="discovery-feature" aria-label={t("featured")}>
                  <div className="discovery-feature__copy">
                    <span className="discovery-feature__label"><span className="discovery-feature__label-line" />{t("featured")}</span>
                    <div className="discovery-feature__body">
                      <h2>{featured.name}</h2>
                      {featured.creatorName && <p className="discovery-feature__creator">{t("byCreator", { name: featured.creatorName })}</p>}
                      <p className="discovery-feature__summary">{descriptionPreview(featured.description) || t("featuredFallback")}</p>
                      {!!featured.tags?.length && <div className="discovery-feature__tags">{featured.tags.slice(0, 3).map((value) => <span key={value}>{value}</span>)}</div>}
                    </div>
                    <div className="discovery-feature__actions">
                      <button type="button" className="discovery-button discovery-button--primary" onClick={() => void handlePlay(featured)} disabled={playLoading}>
                        {playLoading ? <LoaderCircle className="discovery-spin" size={17} /> : <Play size={16} fill="currentColor" />}{t("play")}
                      </button>
                      <button type="button" className="discovery-button discovery-button--quiet" onClick={() => openWorld(featured)}>{t("view")}<ArrowUpRight size={17} /></button>
                    </div>
                  </div>
                  <div className="discovery-feature__art" aria-hidden="true">
                    <span className="discovery-feature__arc" />
                    <span className="discovery-feature__cover-frame"><WorldCover world={featured} className="discovery-feature__cover" eager /></span>
                  </div>
                </section>
              )}

              <section className="discovery-browse" aria-labelledby="discovery-browse-title">
                <div className="discovery-browse__heading">
                  <div><h2 id="discovery-browse-title">{t("browseTitle")}</h2><p>{t("browseHint")}</p></div>
                  <span className="discovery-browse__count" aria-live="polite">{t("countLabel", { count: results.length })}</span>
                </div>
                <div className="discovery-browse__controls">
                  <Select
                    value={sort}
                    onValueChange={(value) => setSort(value as Sort)}
                    options={[{ value: "recent", label: t("sortRecent") }, { value: "popular", label: t("sortPopular") }]}
                    aria-label={t("browseTitle")}
                    className="discovery-sort"
                  />
                </div>
                {tags.length > 0 && (
                  <div className="discovery-tags" aria-label={t("tags")}>
                    <span className="discovery-tags__label">{t("tags")}</span>
                    <div className="discovery-tags__list">
                      {tags.map((value) => (
                        <button key={value} type="button" aria-pressed={tag === value} onClick={() => setTag(tag === value ? null : value)}>{value}</button>
                      ))}
                    </div>
                  </div>
                )}

                {results.length > 0 ? (
                  <div className="discovery-grid">
                    {results.map((world) => <WorldCard key={world.id} world={world} onOpen={openWorld} />)}
                  </div>
                ) : (
                  <div className="discovery-no-results">
                    <h3>{t("noResultsTitle")}</h3><p>{t("noResultsDescription")}</p>
                    <button type="button" onClick={clearFilters}>{t("clearFilters")}</button>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
      {isLocalEdition && <PublishWorldDialog open={publishOpen} onOpenChange={setPublishOpen} worlds={ownedWorlds} onChanged={invalidateWorlds} />}
    </div>
  );
}
