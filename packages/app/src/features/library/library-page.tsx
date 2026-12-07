import { useEffect, useMemo, useRef, useState } from "react";
import { useSearch, useNavigate, useRouter } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useWorldsStore, type WorldItem } from "@/stores/worlds";
import { useUiStore } from "@/stores/ui";
import { useLibraryStore } from "@/stores/library";
import { useSession } from "@/lib/auth-client";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { useUserProfileStore } from "@/stores/user-profile";
import { LibraryGameGrid } from "./library-game-grid";
import { LibraryMyProjects } from "./library-my-projects";
import { LibrarySearchField } from "./library-search-field";
import { LibraryResourcesTab } from "./library-session-media";
import { LibraryBundlesTab } from "@/edition/slots";
import { useEdition } from "@/edition/edition";
import { LibraryDetailPanel } from "./library-detail-panel";
import { LibraryFavoritesView } from "./library-favorites-view";
import { useLibrarySearchStore, type LibraryTab } from "@/stores/library-search";
import { History } from "lucide-react";
import {
  captureStoryReturnContext,
  navigateToStoryReturn,
} from "@/lib/story-return";
import { navigateBackSafely } from "@/lib/safe-back";

export function LibraryPage() {
  const { t } = useTranslation("library");
  const { t: chat } = useTranslation("chat");
  const worlds = useWorldsStore(s => s.worlds);
  const adminLibraryItems = useWorldsStore(s => s.adminLibraryItems);
  const adminLibraryViewerId = useWorldsStore(s => s.adminLibraryViewerId);
  const loading = useWorldsStore(s => s.loading);
  const fetchWorlds = useWorldsStore(s => s.fetchWorlds);
  const libraryLoading = useLibraryStore(s => s.loading);
  const fetchLibrary = useLibraryStore(s => s.fetchLibrary);
  const { data: session } = useSession();
  const { isAuthenticated } = useAuthGuard();
  const {
    worldId: searchWorldId,
    view,
    assetId,
    returnTo,
    returnKey,
  } = useSearch({ from: "/app/library" });
  const navigate = useNavigate();
  const router = useRouter();
  const [selectedItem, setSelectedItem] = useState<WorldItem | null>(null);
  const searchQuery = useLibrarySearchStore((s) => s.query);
  const setSearchQuery = useLibrarySearchStore((s) => s.setQuery);
  const activeTab = useLibrarySearchStore((s) => s.activeTab);
  const setActiveTab = useLibrarySearchStore((s) => s.setActiveTab);
  const { features } = useEdition();
  // Games (hub library) and Bundles are hosted tabs; without them My Projects is home.
  const hiddenTabs = new Set<LibraryTab>([
    ...(features.library ? [] : (["games"] as LibraryTab[])),
    ...(features.bundles ? [] : (["bundle"] as LibraryTab[])),
  ]);
  const defaultViewRequestId = useLibrarySearchStore((s) => s.defaultViewRequestId);
  const previousDefaultViewRequestId = useRef(defaultViewRequestId);
  const fetchProfile = useUserProfileStore((s) => s.fetchProfile);
  const userId = session?.user?.id ?? "";
  const showNsfw = useUserProfileStore((s) => {
    const prefs = s.profile?.preferences;
    const cl = prefs?.contentLevel as string | undefined;
    // After 60fc8321: "r18" / "r18g" → "sensitive". Keep legacy compat for
    // any cookies / state that haven't roundtripped through the server yet.
    if (cl === "sensitive" || cl === "r18" || cl === "r18g") return true;
    // Backward compat: legacy showNsfw boolean (before contentLevel migration)
    if (!cl && prefs?.showNsfw === true) return true;
    return false;
  });

  useEffect(() => {
    if (isAuthenticated) {
      fetchWorlds();
      fetchLibrary();
      fetchProfile();
    }
  }, [isAuthenticated, fetchWorlds, fetchLibrary, fetchProfile]);

  // Sync the tab when the URL `view` param changes mid-session
  // (e.g. the session-export modal navigates to ?view=assets&assetId=…).
  // Without this, the tab state is frozen at mount time.
  useEffect(() => {
    if (view === "assets") setActiveTab("assets");
    else if (view === "review-progress") setActiveTab("projects");
  }, [setActiveTab, view]);

  useEffect(() => {
    if (previousDefaultViewRequestId.current === defaultViewRequestId) return;
    previousDefaultViewRequestId.current = defaultViewRequestId;
    setActiveTab(features.library ? "games" : "projects");
  }, [defaultViewRequestId, setActiveTab, features.library]);

  const searchSelectedItem = useMemo(() => {
    if (!searchWorldId || loading || worlds.length === 0 || !session?.user?.id) return null;
    return worlds.find((world) => world.id === searchWorldId) ?? null;
  }, [searchWorldId, loading, worlds, session?.user?.id]);

  // Entries known only to Library and newly remixed worlds can carry display
  // metadata ahead of the worlds fetch. The URL still owns which detail is open.
  const effectiveSelectedItem = searchSelectedItem ?? (
    searchWorldId && userId && selectedItem?.id === searchWorldId ? selectedItem : null
  );
  const effectiveActiveTab: LibraryTab = effectiveSelectedItem
    ? effectiveSelectedItem.creatorId === userId || !features.library
      ? "projects"
      : "games"
    : hiddenTabs.has(activeTab)
      ? "projects"
      : activeTab;

  function handleRemixComplete(newWorld: WorldItem) {
    navigate({
      to: "/app/library",
      search: {
        worldId: newWorld.id,
        view: undefined,
        assetId: undefined,
        returnTo,
        returnKey,
      },
    });
    useWorldsStore.getState().invalidate();
    setActiveTab("projects");
    setSelectedItem(newWorld);
  }

  function handleSelectItem(item: WorldItem) {
    const returnContext = captureStoryReturnContext();
    setSelectedItem(item);
    navigate({
      to: "/app/library",
      search: {
        worldId: item.id,
        view: undefined,
        assetId: undefined,
        ...returnContext,
      },
    });
  }

  function handleBackFromDetail() {
    navigateToStoryReturn(router.history, { returnTo, returnKey });
  }

  // Determine which list to pass to the detail panel
  function getListForDetailPanel(): WorldItem[] {
    if (effectiveActiveTab === "games") {
      // Library items that have a corresponding world record
      const libraryItems = useLibraryStore.getState().items;
      const libraryWorldIds = new Set(libraryItems.map((li) => li.worldId));
      return worlds.filter((w) => libraryWorldIds.has(w.id));
    }
    if (effectiveActiveTab === "projects") {
      return worlds.filter((w) => w.creatorId === userId || w.sharedInLibrary);
    }
    return [];
  }

  // Favorites view
  if (view === "favorites") {
    return (
      <LibraryFavoritesView
        worlds={worlds}
        onSelectItem={handleSelectItem}
        onBack={() => navigateBackSafely(router.history, "/app/library")}
      />
    );
  }

  // If an item is selected (Games or Projects), show the detail panel
  if (effectiveSelectedItem && (effectiveActiveTab === "games" || effectiveActiveTab === "projects")) {
    return (
      <LibraryDetailPanel
        selectedItem={effectiveSelectedItem}
        allItems={getListForDetailPanel()}
        onSelectItem={handleSelectItem}
        onBack={handleBackFromDetail}
        isProject={effectiveActiveTab === "projects" && effectiveSelectedItem.creatorId === userId}
        onRemixComplete={handleRemixComplete}
        userId={userId}
      />
    );
  }

  const allTabs: { key: LibraryTab; label: string }[] = [
    { key: "games", label: t("tabs.games") },
    { key: "projects", label: t("tabs.myProjects") },
    { key: "assets", label: t("tabs.assets") },
    { key: "bundle", label: t("tabs.bundles") },
  ];
  const tabs = allTabs.filter((tab) => !hiddenTabs.has(tab.key));

  return (
    <div data-scroll-restoration-id="library-main" className="library-page-shell flex h-full w-full min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
      <header className="library-overview-header">
        <div className="library-overview-heading">
          <h1 className="library-overview-title">{t("page.title")}</h1>
          {isAuthenticated && (
            <button type="button" className="library-overview-action"
              onClick={() => useUiStore.getState().openSessionManager()}>
              <History size={16} aria-hidden="true" />{chat("library.title")}
            </button>
          )}
        </div>

        <nav className="library-tabs" aria-label={t("page.title")}>
          {tabs.map((tab) => {
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={effectiveActiveTab === tab.key}
                data-active={effectiveActiveTab === tab.key ? "true" : "false"}
                onClick={() => {
                  setActiveTab(tab.key);
                  setSelectedItem(null);
                  setSearchQuery("");
                  navigate({
                    to: "/app/library",
                    search: {
                      worldId: undefined,
                      view: tab.key === "assets" ? "assets" : undefined,
                      assetId: undefined,
                    },
                    replace: true,
                  });
                }}
                className="library-tab-button"
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Tab Content */}
      {effectiveActiveTab === "games" && (
        <>
          <div className="library-overview-controls"><LibrarySearchField /></div>
          <LibraryGameGrid
            searchQuery={searchQuery}
            onSelectItem={handleSelectItem}
            onRemixComplete={handleRemixComplete}
            showNsfw={showNsfw}
            userId={userId}
            loading={loading || libraryLoading}
          />
        </>
      )}

      {effectiveActiveTab === "projects" && (
        <LibraryMyProjects
          worlds={worlds}
          adminLibraryItems={userId && adminLibraryViewerId === userId ? adminLibraryItems : []}
          userId={userId}
          searchQuery={searchQuery}
          onSelectItem={handleSelectItem}
          loading={loading}
          openReviewProgress={view === "review-progress"}
        />
      )}

      {effectiveActiveTab === "assets" && <LibraryResourcesTab highlightedAssetId={view === "assets" ? assetId : undefined} showBindingHint />}

      {effectiveActiveTab === "bundle" && <LibraryBundlesTab />}


    </div>
  );
}
