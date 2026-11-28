import { useEffect, useLayoutEffect, useState } from "react";

const DEFAULT_TITLE = "AtelierStories";
const apiBase = import.meta.env?.VITE_API_URL || "";

type TabSession = {
  id: string;
  name?: string | null;
  worldId?: string;
  world?: { name?: string | null } | null;
};

type SessionListItem = { id: string; createdAt: string };

/** Match the per-card ordinals used by the session manager. */
export function sessionOrdinal(items: SessionListItem[], sessionId: string): number | null {
  const index = items.slice()
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .findIndex((item) => item.id === sessionId);
  return index < 0 ? null : index + 1;
}

/** Match the card heading, where [Chat] and [VN] are represented by an icon. */
export function chatTabTitle(session: TabSession | null, ordinal: number | null = null): string {
  if (!session) return DEFAULT_TITLE;
  const bot = (session.world?.name ?? "").replace(/^\s*\[(?:chat|vn)\]\s*/i, "").trim();
  const thread = session.name?.trim() || (ordinal == null ? "Session" : `Session ${ordinal}`);
  return [bot, thread].filter(Boolean).join(" · ") || DEFAULT_TITLE;
}

/** ChatView remains mounted while hidden, so only the active matching session
 * may own the browser title. A stale session must not appear while switching. */
export function useChatTabTitle(sessionId: string, session: TabSession | null, isActive: boolean): void {
  const current = session?.id === sessionId ? session : null;
  const [resolvedOrdinal, setResolvedOrdinal] = useState<{ sessionId: string; worldId: string; value: number } | null>(null);
  const worldId = current?.worldId;
  const needsOrdinal = Boolean(current && !current.name?.trim());

  useEffect(() => {
    if (!isActive || !needsOrdinal || !worldId) return;
    const controller = new AbortController();
    void fetch(`${apiBase}/api/sessions?worldId=${encodeURIComponent(worldId)}`, {
      credentials: "include",
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) return;
      const payload = await response.json();
      if (controller.signal.aborted || !Array.isArray(payload.data)) return;
      const value = sessionOrdinal(payload.data, sessionId);
      if (value != null) setResolvedOrdinal({ sessionId, worldId, value });
    }).catch(() => {
      // A generic Session label is preferable to a wrong ordinal if lookup fails.
    });
    return () => controller.abort();
  }, [isActive, needsOrdinal, sessionId, worldId]);

  const ordinal = resolvedOrdinal?.sessionId === sessionId && resolvedOrdinal.worldId === worldId
    ? resolvedOrdinal.value
    : null;
  const title = chatTabTitle(current, ordinal);

  useLayoutEffect(() => {
    if (!isActive) return;
    document.title = title;
    return () => { document.title = DEFAULT_TITLE; };
  }, [isActive, title]);
}
