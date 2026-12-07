import { useEffect, useMemo, useRef, useState } from "react";
import { getRouteApi, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowDownWideNarrow, BookOpen, Check, ChevronLeft, ChevronRight, History, LoaderCircle, RotateCcw, Search, Upload } from "lucide-react";
import { CardFormatTitle } from "@/components/card-format-title";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsLocalEdition } from "@/edition/edition";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { useStoryNavigation } from "@/hooks/use-story-navigation";
import { resolveImageUrl } from "@/lib/asset-url";
import { CroppedImage } from "@/lib/cover-crop";
import { recordWorldHistoryClick } from "@/lib/history-clicks";
import { lastOpenedSession } from "@/lib/last-discover-session";
import { renderProfileBioMarkdown, stripMarkdownForPreview } from "@/lib/markdown";
import { scrollPageTo } from "@/lib/page-scroll";
import { openStoryCard, useStoryArticle } from "@/lib/story-card-article";
import { captureStoryReturnContext, type StoryReturnContext } from "@/lib/story-return";
import { useDiscoverySearchStore } from "@/stores/discovery-search";
import { useUiStore } from "@/stores/ui";
import { useUserProfileStore } from "@/stores/user-profile";
import { useWorldsStore, type DiscoverOpening, type WorldItem } from "@/stores/worlds";
import type { SavedSession } from "@/features/sessions/session-library";
import { PublishWorldDialog } from "./publish-world-dialog";
import "./discovery-page.css";
import "./discover-catalog.css";

const api = import.meta.env.VITE_API_URL || "";
const discoverRoute = getRouteApi("/app/hub");
function Resume({ userId }: { userId: string }) {
  const { t } = useTranslation("discovery");
  const go = useStoryNavigation();
  const [save, setSave] = useState<SavedSession | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(`${api}/api/sessions`, { credentials: "include", signal: controller.signal });
        if (!res.ok) return;
        const { data } = await res.json() as { data: SavedSession[] };
        const lastId = lastOpenedSession(userId);
        const recent = data.find(row => row.id === lastId) ?? (data.length === 1 ? data[0] : null);
        if (!controller.signal.aborted) setSave(recent ?? null);
      } catch { /* The Sessions button also works when this shortcut is unavailable. */ }
    }
    void load();
    window.addEventListener("sessions-changed", load);
    return () => { controller.abort(); window.removeEventListener("sessions-changed", load); };
  }, [userId]);
  if (!save) return null;
  return <button type="button" className="ds-resume" onClick={() => void go(save.id)}>
    <History size={16} aria-hidden="true" /><span>{t("resume")} <strong>{save.name?.trim() || save.worldName}</strong></span><ChevronRight size={15} aria-hidden="true" />
  </button>;
}

function classicCover(world: WorldItem) {
  return {
    image: world.thumbnailUrl || world.bannerImageUrl,
    crop: world.thumbnailUrl ? world.coverCrop : world.bannerCrop,
  };
}

function ClassicStoryCard({ world, onOpen, eager }: { world: WorldItem; onOpen: () => void; eager: boolean }) {
  const { t } = useTranslation("discovery");
  const title = world.name;
  const { image, crop } = classicCover(world);
  const description = stripMarkdownForPreview(world.description ?? "");
  const author = world.creatorName;
  return <button
    type="button"
    className="ds-poster"
    data-story-card={world.id}
    data-story-card-trigger=""
    onClick={event => openStoryCard(event.currentTarget, world.id, onOpen)}
    aria-label={t("openStory", { title })}
    aria-haspopup="dialog"
  >
    {image ? <CroppedImage src={image} alt="" crop={crop} className={world.blurCover ? "ds-art ds-art-blur" : "ds-art"} loading={eager ? "eager" : "lazy"} width={480} />
      : <span className="ds-cover-empty"><BookOpen size={45} strokeWidth={1} /></span>}
    <span className="ds-shade" />
    {author && <span className="ds-author">{author}</span>}
    <span className="ds-caption">
      <strong><CardFormatTitle name={title} /></strong>
      {description && <span className="ds-synopsis">{description}</span>}
      <span className="ds-tags">{(world.tags ?? []).slice(0, 2).map(tag => <span key={tag}>{tag}</span>)}</span>
    </span>
  </button>;
}

function sceneCover(world: WorldItem, opening?: DiscoverOpening) {
  if (opening?.image) return { image: opening.image, crop: undefined };
  if (world.bannerImageUrl) return { image: world.bannerImageUrl, crop: world.bannerCrop };
  return classicCover(world);
}

function SceneStoryCard({ world, onOpen, eager }: {
  world: WorldItem;
  onOpen: (opening?: DiscoverOpening) => void;
  eager: boolean;
}) {
  const { t } = useTranslation("discovery");
  const [openingId, setOpeningId] = useState<string>();
  const touch = useRef<{x: number; y: number} | null>(null);
  const swiped = useRef(false);
  const openings = world.discoverOpenings ?? [];
  const index = Math.max(0, openings.findIndex(item => item.id === openingId));
  const opening = openings[index];
  const title = world.name;
  const description = stripMarkdownForPreview(opening?.hook || world.description || "");
  const { image, crop } = sceneCover(world, opening);
  const creator = world.creatorName;
  function move(by: number) {
    setOpeningId(openings[(index + by + openings.length) % openings.length]?.id);
  }
  return <article className="ds-scene" data-story-card={world.id}>
    <button type="button" className="ds-scene-main" data-story-card-trigger=""
      aria-label={t("openStory", { title })} aria-haspopup="dialog"
      onClick={event => {
        const shouldOpen = !swiped.current || event.detail === 0;
        swiped.current = false;
        if (!shouldOpen) return;
        const card = event.currentTarget.closest<HTMLElement>("[data-story-card]") ?? event.currentTarget;
        openStoryCard(card, world.id, () => onOpen(opening));
      }}
      onPointerDown={() => { swiped.current = false; }}
      onTouchStart={e => { touch.current = {x: e.touches[0]!.clientX, y: e.touches[0]!.clientY}; }}
      onTouchCancel={() => { touch.current = null; }}
      onTouchEnd={e => {
        if (!touch.current || openings.length < 2) return;
        const dx = e.changedTouches[0]!.clientX - touch.current.x;
        const dy = e.changedTouches[0]!.clientY - touch.current.y;
        touch.current = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
          swiped.current = true;
          move(dx < 0 ? 1 : -1);
        }
      }}>
      <span className="ds-scene-media">
        {image ? <CroppedImage key={image} src={image} alt="" crop={crop} width={640} loading={eager ? "eager" : "lazy"}
          className={world.blurCover ? "ds-art ds-art-blur" : "ds-art"} /> : <span className="ds-cover-empty"><BookOpen size={36} /></span>}
      </span>
      <span className="ds-scene-copy">
        <strong><CardFormatTitle name={title} /></strong>
        {description && <span className="ds-scene-hook">{description}</span>}
        <span className="ds-scene-meta">
          {!!world.discoverCast?.length && !world.blurCover && <span className="ds-scene-cast">{world.discoverCast.slice(0,5).map((c,i) =>
            <img key={i} src={resolveImageUrl(c.portrait)} alt={c.name} title={c.name} loading="lazy" onError={e => {e.currentTarget.hidden = true;}} />)}</span>}
          {creator && <span className="ds-scene-credit">{t("byCreator", {name: creator})}</span>}
        </span>
        <span className="ds-tags">{(world.tags ?? []).slice(0,2).map(tag => <span key={tag}>{tag}</span>)}</span>
      </span>
    </button>
    {openings.length > 1 && <div className="ds-scene-controls">
      <button type="button" aria-label={t("previousOpening")} onClick={() => move(-1)}><ChevronLeft size={16}/></button>
      <span aria-live="polite">{index + 1} / {openings.length}</span>
      <button type="button" aria-label={t("nextOpening")} onClick={() => move(1)}><ChevronRight size={16}/></button>
    </div>}
  </article>;
}

function DiscoverStoryArticle({ world, opening, sceneView, onClose, onView }: {
  world: WorldItem;
  opening?: DiscoverOpening;
  sceneView: boolean;
  onClose: () => void;
  onView: () => void;
}) {
  const { t } = useTranslation("discovery");
  const { image, crop } = sceneView || opening ? sceneCover(world, opening) : classicCover(world);
  const synopsis = world.description?.trim() ?? "";
  const hook = opening?.hook?.trim() ?? "";
  const title = opening?.name?.trim() || world.name;
  const credit = opening && title !== world.name ? world.name
    : world.creatorName ? t("byCreator", { name: world.creatorName }) : undefined;
  const prose = hook && stripMarkdownForPreview(hook) !== stripMarkdownForPreview(synopsis)
    ? [hook, synopsis].filter(Boolean).join("\n\n")
    : synopsis || hook;
  const tags = world.tags ?? [];
  const { articleRef, close, dragHandleProps } = useStoryArticle(world.id, onClose);

  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent
      ref={articleRef}
      className="ds-reader"
      data-story-article={world.id}
      aria-describedby={undefined}
      onOpenAutoFocus={event => {
        if (!(event.currentTarget instanceof HTMLElement)) return;
        const closeButton = event.currentTarget.querySelector<HTMLButtonElement>("[data-vn-dialog-close]");
        if (!closeButton) return;
        event.preventDefault();
        closeButton.focus({ preventScroll: true });
      }}
    >
      <div className="ds-reader-scroll">
        <div className="ds-reader-hero">
          {image ? <CroppedImage src={image} alt="" crop={crop}
            className={world.blurCover ? "ds-art ds-art-blur" : "ds-art"} />
            : <div className="ds-cover-empty"><BookOpen size={36} aria-hidden="true" /></div>}
          <span className="ds-reader-handle" aria-hidden="true" {...dragHandleProps} />
        </div>
        <article className="ds-reader-body">
          {credit && <span className="ds-reader-credit">{credit}</span>}
          <DialogTitle data-vn-dialog-title={undefined} className="ds-reader-title">{title}</DialogTitle>
          {prose && <div className="ds-reader-prose" dangerouslySetInnerHTML={{ __html: renderProfileBioMarkdown(prose) }} />}
          {tags.length > 0 && <div className="ds-tags ds-reader-tags" role="group" aria-label={t("tags")}>
            {tags.map(tag => <span key={tag}>{tag}</span>)}
          </div>}
          <button type="button" className="ds-play" onClick={onView}>{t("view")}</button>
        </article>
      </div>
    </DialogContent>
  </Dialog>;
}

export function DiscoveryPage() {
  const { t } = useTranslation("discovery");
  const navigate = useNavigate();
  const router = useRouter();
  const { previewStory, previewOpening } = discoverRoute.useSearch();
  const previewReturn = useRouterState({
    select: ({ location }) => {
      const state = location.state as typeof location.state & { discoverPreviewReturn?: StoryReturnContext };
      return state.discoverPreviewReturn;
    },
  });
  const { isAuthenticated, isPending, requireAuth, session } = useAuthGuard();
  const local = useIsLocalEdition();
  const userId = session?.user?.id ?? "";
  const { worlds, loading, error, lastFetchedAt, fetchWorlds, invalidate } = useWorldsStore();
  const { query, setQuery, tag, setTag, sort, setSort } = useDiscoverySearchStore();
  const searchInput = useRef<HTMLInputElement>(null);
  const discoverScroll = useRef<HTMLDivElement>(null);

  function confirmSearch() {
    scrollPageTo(discoverScroll.current, 0);
    searchInput.current?.blur();
  }
  const showSensitive = useUserProfileStore(state => {
    const prefs = state.profile?.preferences;
    const level = prefs?.contentLevel as string | undefined;
    return level === "sensitive" || level === "r18" || level === "r18g" || (!level && prefs?.showNsfw === true);
  });
  const sceneView = useUserProfileStore(state => state.profile?.preferences.newDiscoverCardView !== false);
  const sortChoices = [
    { value: "recent", label: t("sortRecent") },
    { value: "popular", label: t("sortPopular") },
  ] as const;
  const [publish, setPublish] = useState(false);
  useEffect(() => { if (isAuthenticated) void fetchWorlds(); }, [isAuthenticated, fetchWorlds]);
  const published = useMemo(() => worlds.filter(w => w.isPublished && w.status === "published" && w.visibility === "public" && (!w.isNsfw || showSensitive))
    .sort((a, b) => (sort === "popular" ? (b.downloadCount ?? 0) - (a.downloadCount ?? 0) : 0) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt)), [worlds, sort, showSensitive]);
  const tags = [...new Set(published.flatMap(world => world.tags ?? []))];
  const needle = query.trim().toLocaleLowerCase();
  const shown = published.filter(world => {
    const genres = world.tags ?? [];
    if (tag && !genres.includes(tag)) return false;
    if (!needle) return true;
    return [world.name, world.description, world.creatorName, ...genres].some(text => text?.toLocaleLowerCase().includes(needle));
  });
  const previewWorld = isAuthenticated && previewStory ? published.find(world => world.id === previewStory) : undefined;
  const previewItem = previewWorld?.discoverOpenings?.find(opening => opening.id === previewOpening);

  function openDetails(world: WorldItem, returnContext = captureStoryReturnContext(), replace = false) {
    recordWorldHistoryClick({ worldId: world.id, worldName: world.name, worldThumbnailUrl: world.thumbnailUrl, source: "discovery", interaction: "card-click" });
    void navigate({
      to: "/app/library",
      search: { worldId: world.id, view: undefined, assetId: undefined, ...returnContext },
      state: (previous) => ({ ...previous, discoverPreviewReturn: undefined }),
      replace,
    });
  }

  function openCard(world: WorldItem, opening?: DiscoverOpening) {
    const returnContext = captureStoryReturnContext();
    void navigate({
      to: "/app/hub",
      search: (previous) => ({ ...previous, previewStory: world.id, previewOpening: opening?.id }),
      state: (previous) => ({ ...previous, discoverPreviewReturn: returnContext }),
      resetScroll: false,
    });
  }

  function clearPreview() {
    return navigate({
      to: "/app/hub",
      search: (previous) => ({ ...previous, previewStory: undefined, previewOpening: undefined }),
      state: (previous) => ({ ...previous, discoverPreviewReturn: undefined }),
      replace: true,
      resetScroll: false,
    });
  }

  function closePreview() {
    if (previewReturn && router.history.canGoBack()) router.history.back();
    else void clearPreview();
  }

  async function viewPreview(world: WorldItem) {
    if (previewReturn) {
      openDetails(world, previewReturn, true);
      return;
    }
    await clearPreview();
    openDetails(world);
  }
  const waiting = isPending || (isAuthenticated && lastFetchedAt === null && !error) || (loading && !worlds.length);
  return <div className="hub-page-root ds-page">
    <div ref={discoverScroll} className="hub-layout-scroll ds-scroll" data-scroll-restoration-id="hub-main"><main className="hub-container ds-content">
      <header className="ds-heading"><div><h1>{t("pageTitle")}</h1>
        {!sceneView && <span className="text-sm text-sub">{t("classicView")}</span>}</div>
        {isAuthenticated && <div className="ds-header-actions">
          <button type="button" onClick={() => useUiStore.getState().openSessionManager()}><History size={16} />{t("sessions")}</button>
          {local && <button type="button" onClick={() => setPublish(true)} aria-label={t("publishAction")}><Upload size={16} /><span className="ds-publish-label">{t("publishAction")}</span></button>}
        </div>}
      </header>
      <div className="ds-search-bar">
        <div className="ds-search" role="search">
          <input
            ref={searchInput}
            type="search"
            aria-label={t("searchStories")}
            placeholder={t("searchStories")}
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && event.keyCode !== 229) confirmSearch();
            }}
          />
          <button type="button" aria-label={t("searchStories")} onClick={confirmSearch}>
            <Search size={16} aria-hidden="true" />
          </button>
        </div>
        {published.length > 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger className="ds-sort" type="button" aria-label={t("sortStories")}
              title={t(sort === "recent" ? "sortRecent" : "sortPopular")}>
              <ArrowDownWideNarrow size={16} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {sortChoices.map(({ value, label }) => (
                <DropdownMenuItem key={value} role="menuitemradio" aria-checked={sort === value} onSelect={() => setSort(value)}>
                  <span className="flex-1">{label}</span>
                  {sort === value && <Check aria-hidden="true" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {waiting ? <p className="ds-state" role="status"><LoaderCircle size={20} className="animate-spin" />{t("loading")}</p>
      : !isAuthenticated ? <div className="ds-state"><h2>{t("signInTitle")}</h2><button type="button" onClick={() => requireAuth("use this feature")}>{t("signIn")}</button></div>
      : <>
        {userId && <Resume key={userId} userId={userId} />}
        {error && <div className="ds-error" role="alert">{t("errorTitle")} <button type="button" onClick={invalidate}><RotateCcw size={14} />{t("retry")}</button></div>}
        {tags.length > 0 && <div className="ds-filters">
          <div className="ds-genres" role="group" aria-label={t("tags")}>
            {[null, ...tags].map(value => <button type="button" key={value ?? ""} aria-pressed={value === tag} onClick={() => setTag(value === tag ? null : value)}>
              {value === tag && <Check size={14} />}{value ?? t("allGenres")}
            </button>)}
          </div>
        </div>}
        {shown.length ? <div className={sceneView ? "ds-scene-grid" : "ds-grid"}>{shown.map((world,i) => {
          return sceneView ? <SceneStoryCard key={world.id} world={world} eager={i < 3} onOpen={opening => openCard(world, opening)} />
            : <ClassicStoryCard key={world.id} world={world} eager={i < 5} onOpen={() => openCard(world)} />;
        })}</div>
          : <div className="ds-state" role="status"><BookOpen size={30} /><h2>{t(needle || tag ? "noResultsTitle" : "publicOnlyEmptyTitle")}</h2>
            {(needle || tag) && <button type="button" onClick={() => {setQuery("");setTag(null);}}>{t("clearFilters")}</button>}</div>}
      </>}
    </main></div>
    {local && isAuthenticated && <PublishWorldDialog open={publish} onOpenChange={setPublish} worlds={worlds.filter(w => w.creatorId === userId)} onChanged={invalidate} />}
    {previewWorld && <DiscoverStoryArticle
      key={previewWorld.id + "/" + (previewItem?.id ?? "")}
      world={previewWorld}
      opening={previewItem}
      sceneView={sceneView}
      onClose={closePreview}
      onView={() => { void viewPreview(previewWorld); }}
    />}
  </div>;
}
