import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  Check,
  Ellipsis,
  FileDown,
  FileUp,
  GitBranch,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
  SquareCheck,
  Trash2,
  X,
} from "lucide-react";
import { ModalHeader } from "@/components/ui/modal-surface";
import { ModalFrame, ModalPanel } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { clearSessionPickerCache } from "@/lib/session-picker-cache";
import { stripMarkdownForPreview } from "@/lib/markdown";
import { formatTimeAgo } from "@/lib/format-time";
import { formatPlaytimeHours } from "@/lib/playtime";
import { useUiStore } from "@/stores/ui";
import { syncCurrentSessionName } from "./session-name-sync";
import { SessionArchiveDialog } from "@/features/chat/session-archive-dialog";
import "./session-library.css";

export interface SavedSession {
  id: string;
  name: string | null;
  worldId: string;
  worldName: string;
  worldThumbnailUrl: string | null;
  worldLanguage: string | null;
  languageGroupId: string | null;
  parentSessionId: string | null;
  lastMessageId: string | null;
  lastMessagePreview: string | null;
  messageCount: number;
  playtimeSeconds: number;
  updatedAt: string;
  createdAt: string;
}

interface Props {
  rows: SavedSession[];
  setRows: React.Dispatch<React.SetStateAction<SavedSession[]>>;
  loading: boolean;
  failed: boolean;
  reload: () => void;
  scope?: string;
  close: () => void;
  resume: (id: string) => void | Promise<unknown>;
  start: (world?: SavedSession) => void;
}

const api = import.meta.env.VITE_API_URL || "";
export function SessionLibrary({
  rows,
  setRows,
  loading,
  failed,
  reload,
  scope,
  close,
  resume,
  start,
}: Props) {
  const { t, i18n } = useTranslation("chat");
  const { t: common } = useTranslation("common");
  const [query, setQuery] = useState("");
  const [world, setWorld] = useState("");
  const [family, setFamily] = useState("");
  const [order, setOrder] = useState("recent");
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [review, setReview] = useState<string[] | null>(null);
  const [rename, setRename] = useState<SavedSession | null>(null);
  const [name, setName] = useState("");
  const [archive, setArchive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(40);
  const list = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const activeId = location.pathname.match(/^\/app\/chat\/([^/]+)/)?.[1];
  const worlds = useMemo(
    () => new Map(rows.map((row) => [row.worldId, row])),
    [rows],
  );
  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
  const ordinals = useRef(new Map<string, number>());
  const nextOrdinal = useRef(new Map<string, number>());
  const names = useMemo(() => {
    const result = new Map<string, string>();
    for (const row of [...rows].sort(
      (a, b) =>
        a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    )) {
      let ordinal = ordinals.current.get(row.id);
      if (ordinal === undefined) {
        ordinal = (nextOrdinal.current.get(row.worldId) ?? 0) + 1;
        nextOrdinal.current.set(row.worldId, ordinal);
        ordinals.current.set(row.id, ordinal);
      }
      result.set(row.id, row.name?.trim() || t("library.unnamed", { ordinal }));
    }
    return result;
  }, [rows, t]);
  const roots = useMemo(() => {
    const result = new Map<string, string>();
    for (const row of rows) {
      const path = new Set<string>();
      let root = row;
      while (
        root.parentSessionId &&
        byId.has(root.parentSessionId) &&
        !result.has(root.id) &&
        !path.has(root.id)
      ) {
        path.add(root.id);
        root = byId.get(root.parentSessionId)!;
      }
      const id = result.get(root.id) ?? root.id;
      result.set(row.id, id);
      for (const child of path) result.set(child, id);
    }
    return result;
  }, [rows, byId]);
  const parents = useMemo(
    () => new Set(rows.map((row) => row.parentSessionId)),
    [rows],
  );
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return rows
      .filter(
        (row) =>
          (!family || roots.get(row.id) === family) &&
          (!world || world === row.worldId) &&
          [names.get(row.id), row.worldName, row.lastMessagePreview].some(
            (text) => (text ?? "").toLocaleLowerCase().includes(term),
          ),
      )
      .sort((a, b) =>
        order === "fewest" && a.messageCount !== b.messageCount
          ? a.messageCount - b.messageCount
          : order === "oldest"
            ? a.updatedAt.localeCompare(b.updatedAt)
            : b.updatedAt.localeCompare(a.updatedAt),
      );
  }, [rows, names, query, order, world, family, roots]);
  useEffect(() => {
    setLimit(40);
    list.current?.scrollTo(0, 0);
  }, [query, order, world, family]);
  const selectable = filtered.filter((row) => row.id !== activeId);
  const allChecked =
    selectable.length > 0 && selectable.every((row) => selection?.has(row.id));
  const selected = [...(selection ?? [])].filter((id) => byId.has(id));
  const reviewed = (review ?? []).flatMap((id) => byId.get(id) ?? []);
  const changeSelection = (ids: string[], add: boolean) =>
    setSelection((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (add) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const run = async (task: () => Promise<unknown>, message: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch {
      setError(message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const exit = () => {
    if (lock.current) return;
    setError("");
    if (review) setReview(null);
    else if (rename) setRename(null);
    else if (selection) setSelection(null);
    else close();
  };
  const saveName = () =>
    run(async () => {
      if (!rename) return;
      const trimmed = name.trim();
      const res = await fetch(
        `${api}/api/sessions/${encodeURIComponent(rename.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed }),
        },
      );
      if (!res.ok) throw new Error();
      setRows((prev) =>
        prev.map((row) =>
          row.id === rename.id ? { ...row, name: trimmed || null } : row,
        ),
      );
      clearSessionPickerCache();
      void syncCurrentSessionName(rename.id, trimmed || null);
      setRename(null);
    }, t("header.renameFailed"));
  const branch = (row: SavedSession) =>
    run(async () => {
      const res = await fetch(
        `${api}/api/sessions/${encodeURIComponent(row.id)}/branch`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messageId: row.lastMessageId }),
        },
      );
      if (!res.ok) throw new Error();
      const { data } = await res.json();
      clearSessionPickerCache();
      window.dispatchEvent(new Event("sessions-changed"));
      reload();
      await resume(data.sessionId);
    }, t("library.branchFailed"));
  const remove = () =>
    run(async () => {
      const ids = reviewed.map((row) => row.id);
      if (!ids.length) return;
      const res = await fetch(`${api}/api/sessions/bulk-delete`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) throw new Error();
      // Missing IDs are also gone from this user's library (e.g. another browser deleted them).
      const removed = new Set(ids);
      setRows((prev) =>
        prev
          .filter((row) => !removed.has(row.id))
          .map((row) =>
            row.parentSessionId && removed.has(row.parentSessionId)
              ? { ...row, parentSessionId: null }
              : row,
          ),
      );
      clearSessionPickerCache();
      window.dispatchEvent(new Event("sessions-changed"));
      for (const id of new Set(reviewed.map((row) => row.worldId))) {
        if (!rows.some((row) => row.worldId === id && !removed.has(row.id)))
          useUiStore.getState().removeRecentPlayedWorld(id);
      }
      setFamily("");
      if (
        world &&
        !rows.some((row) => row.worldId === world && !removed.has(row.id))
      )
        setWorld("");
      setReview(null);
      setSelection(null);
    }, t("header.deleteFailed"));
  const worldLabel = (row: SavedSession) => row.worldName || t("unknownWorld");
  const thumbnail = (row: SavedSession) =>
    row.worldThumbnailUrl ? (
      <img
        loading="lazy"
        className="sl-cover"
        src={row.worldThumbnailUrl}
        alt=""
      />
    ) : (
      <span className="sl-cover">
        <BookOpen size={20} />
      </span>
    );
  if (archive !== null)
    return (
      <SessionArchiveDialog
        open
        sessionId={archive || undefined}
        onClose={() => setArchive(null)}
        onImported={close}
      />
    );
  const title = review
    ? t("library.review")
    : rename
      ? t("header.renameSession")
      : scope || t("library.title");
  return (
    <ModalFrame onDismiss={exit}>
      <ModalPanel
        aria-label={title}
        mobileSheet
        overlayClassName="z-[90]"
        className="sl-panel z-[90] sm:max-w-3xl"
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          exit();
        }}
      >
        <ModalHeader asChild>
          <header className="sl-head">
            <div>
              <h2 data-vn-dialog-title="">{title}</h2>
              {!review && !rename && (
                <p>
                  {scope ? t("library.title") + " · " : ""}
                  {t("library.count", { count: rows.length })}
                </p>
              )}
            </div>
            <button
              className="sl-icon"
              onClick={exit}
              disabled={busy}
              aria-label={common("action.close")}
            >
              <X />
            </button>
          </header>
        </ModalHeader>
        {error && (
          <p className="sl-error" role="alert">
            {error}
          </p>
        )}
        {review ? (
          <>
            <p className="sl-intro">
              {t("library.confirm", { count: reviewed.length })}
            </p>
            <div className="sl-list" ref={list}>
              {reviewed.map((row) => (
                <div className="sl-review" key={row.id}>
                  {thumbnail(row)}
                  <div>
                    <strong>{names.get(row.id)}</strong>
                    <small>{worldLabel(row)}</small>
                  </div>
                </div>
              ))}
            </div>
            <footer className="sl-foot">
              <button className="sl-control" onClick={exit} disabled={busy}>
                {common("action.cancel")}
              </button>
              <HoldToConfirm
                className="sl-danger"
                disabled={busy || !reviewed.length}
                onClick={remove}
              >
                {t("library.deleteCount", { count: reviewed.length })}
              </HoldToConfirm>
            </footer>
          </>
        ) : rename ? (
          <form
            className="sl-form"
            onSubmit={(e) => {
              e.preventDefault();
              void saveName();
            }}
          >
            <label>
              {t("header.sessionName")}
              <input
                autoFocus
                maxLength={100}
                value={name}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <footer className="sl-foot">
              <button
                className="sl-control"
                type="button"
                disabled={busy}
                onClick={exit}
              >
                {common("action.cancel")}
              </button>
              <button className="sl-primary" disabled={busy}>
                <Check />
                {common("action.save")}
              </button>
            </footer>
          </form>
        ) : (
          <>
            <div className="sl-tools">
              <label className="sl-search">
                <Search />
                <input
                  aria-label={t("sessionSearch")}
                  placeholder={t("sessionSearch")}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <div className="sl-filters">
                {!scope && (
                  <select
                    aria-label={t("library.world")}
                    value={world}
                    onChange={(e) => {
                      setWorld(e.target.value);
                      setFamily("");
                    }}
                  >
                    <option value="">{t("library.world")}</option>
                    {[...worlds.values()]
                      .sort((a, b) =>
                        worldLabel(a).localeCompare(worldLabel(b)),
                      )
                      .map((row) => (
                        <option key={row.worldId} value={row.worldId}>
                          {worldLabel(row)}
                        </option>
                      ))}
                  </select>
                )}
                <select
                  aria-label={t("library.sort")}
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                >
                  {(["recent", "oldest", "fewest"] as const).map((key) => (
                    <option key={key} value={key}>
                      {t(`library.${key}` as const)}
                    </option>
                  ))}
                </select>
                <button
                  className="sl-control sl-select"
                  disabled={!rows.length || busy}
                  aria-pressed={selection !== null}
                  onClick={() => setSelection(selection ? null : new Set())}
                >
                  <SquareCheck />
                  {selection ? common("action.cancel") : t("library.select")}
                </button>
              </div>
            </div>
            {family && (
              <button
                className="sl-family sl-control"
                onClick={() => setFamily("")}
              >
                <GitBranch size={14} />
                {t("library.related")}
                <X size={14} />
              </button>
            )}
            {selection && (
              <label className="sl-all">
                <input
                  type="checkbox"
                  checked={allChecked}
                  ref={(el) => {
                    if (el)
                      el.indeterminate =
                        !allChecked &&
                        selectable.some((row) => selection.has(row.id));
                  }}
                  disabled={!selectable.length}
                  onChange={() =>
                    changeSelection(
                      selectable.map((row) => row.id),
                      !allChecked,
                    )
                  }
                />
                {t("library.selectMatches", { count: selectable.length })}
              </label>
            )}
            <div className="sl-list" ref={list}>
              {loading ? (
                <div className="sl-empty" role="status">
                  <Loader2 className="animate-spin" />
                  {common("state.loading")}
                </div>
              ) : failed ? (
                <div className="sl-empty" role="alert">
                  {t("library.loadError")}
                  <button className="sl-control" onClick={reload}>
                    {common("action.retry")}
                  </button>
                </div>
              ) : filtered.length === 0 ? (
                <p className="sl-empty">
                  {rows.length
                    ? t("noMatchingSessions")
                    : t("header.noSessions")}
                </p>
              ) : (
                filtered.slice(0, limit).map((row, index) => {
                  const current = activeId === row.id;
                  const featured =
                    !selection && index === 0 && !query && order === "recent";
                  const parent = row.parentSessionId
                    ? names.get(row.parentSessionId)
                    : null;
                  const info = (
                    <span className="sl-copy">
                      <span className="sl-world">
                        {worldLabel(row)}
                        {row.worldLanguage && scope
                          ? " · " + row.worldLanguage.toUpperCase()
                          : ""}
                      </span>
                      <strong>{names.get(row.id)}</strong>
                      {row.lastMessagePreview && (
                        <span className="sl-preview">
                          {stripMarkdownForPreview(row.lastMessagePreview)}
                        </span>
                      )}
                      <small>
                        {current && <b>{t("library.open")} · </b>}
                        {formatTimeAgo(row.updatedAt, i18n.language)} ·{" "}
                        {t("library.messages", { count: row.messageCount })} ·{" "}
                        {formatPlaytimeHours(row.playtimeSeconds)}
                      </small>
                      {row.parentSessionId && (
                        <small className="sl-branch">
                          <GitBranch size={13} />
                          {parent
                            ? t("library.from", { name: parent })
                            : t("header.branchBadge")}
                        </small>
                      )}
                    </span>
                  );
                  return (
                    <div
                      key={row.id}
                      className="sl-row"
                      data-featured={featured || undefined}
                      data-selected={selection?.has(row.id) || undefined}
                    >
                      {selection ? (
                        <label className="sl-entry">
                          <input
                            type="checkbox"
                            disabled={current}
                            checked={selection.has(row.id)}
                            aria-label={names.get(row.id)}
                            onChange={(e) =>
                              changeSelection([row.id], e.target.checked)
                            }
                          />
                          {info}
                        </label>
                      ) : (
                        <>
                          <button
                            className="sl-entry"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await resume(row.id);
                              }, t("header.loadSessionFailed"))
                            }
                          >
                            {thumbnail(row)}
                            {info}
                            <span className="sl-resume">
                              <Play size={15} />
                              {featured && <span>{t("library.resume")}</span>}
                            </span>
                          </button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                disabled={busy}
                                className="sl-icon"
                                aria-label={t("library.actions", {
                                  name: names.get(row.id),
                                })}
                              >
                                <Ellipsis />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="sl-menu z-[100]"
                            >
                              <DropdownMenuItem
                                onSelect={() => {
                                  setName(row.name ?? "");
                                  setRename(row);
                                }}
                              >
                                <Pencil />
                                {t("header.renameSession")}
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => start(row)}>
                                <Plus />
                                {t("library.newInWorld")}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={!row.lastMessageId}
                                onSelect={() => void branch(row)}
                              >
                                <GitBranch />
                                {t("library.branch")}
                              </DropdownMenuItem>
                              {(row.parentSessionId || parents.has(row.id)) && (
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setQuery("");
                                    setFamily(roots.get(row.id) ?? row.id);
                                  }}
                                >
                                  <GitBranch />
                                  {t("library.related")}
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onSelect={() => setArchive(row.id)}
                              >
                                <FileDown />
                                {t("library.export")}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={current}
                                onSelect={() => setReview([row.id])}
                              >
                                <Trash2 />
                                {t("header.deleteSession")}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </>
                      )}
                    </div>
                  );
                })
              )}
              {filtered.length > limit && (
                <button
                  className="sl-control"
                  onClick={() => setLimit((n) => n + 40)}
                >
                  {t("library.more")}
                </button>
              )}
            </div>
            <footer className="sl-foot">
              {selection ? (
                <>
                  <strong aria-live="polite">
                    {t("library.selected", { count: selected.length })}
                  </strong>
                  <button
                    className="sl-control"
                    disabled={!selected.length}
                    onClick={() => setReview(selected)}
                  >
                    <Trash2 />
                    {common("action.delete")}
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="sl-control"
                    disabled={busy}
                    onClick={() => setArchive("")}
                  >
                    <FileUp />
                    {t("library.import")}
                  </button>
                  <button
                    className="sl-primary"
                    disabled={busy}
                    onClick={() => start(worlds.get(world))}
                  >
                    <Plus />
                    {t("header.newSession")}
                  </button>
                </>
              )}
            </footer>
          </>
        )}
      </ModalPanel>
    </ModalFrame>
  );
}
