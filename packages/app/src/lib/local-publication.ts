export interface LocalPublication {
  id: string;
  status: string;
  isPublished: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export class LocalPublicationError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = "LocalPublicationError";
  }
}

/** Local installations publish directly to Discover without hosted review. */
export async function setLocalWorldPublication(worldId: string, published: boolean): Promise<LocalPublication> {
  const apiBase = import.meta.env.VITE_API_URL || "";
  const response = await fetch(`${apiBase}/api/worlds/${encodeURIComponent(worldId)}/local-publication`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ published }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: unknown; code?: unknown } | null;
    throw new LocalPublicationError(
      typeof body?.error === "string" ? body.error : `Local publication failed (${response.status})`,
      typeof body?.code === "string" ? body.code : undefined,
    );
  }
  const result = await response.json() as { data: LocalPublication };
  return result.data;
}

/** Apply this exact saved working copy to an already-live local card. */
export async function publishLocalWorldUpdate(worldId: string, expectedUpdatedAt: string | null): Promise<void> {
  const apiBase = import.meta.env.VITE_API_URL || "";
  const response = await fetch(`${apiBase}/api/worlds/${encodeURIComponent(worldId)}/pending/publish`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedUpdatedAt }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string; code?: string } | null;
    throw new LocalPublicationError(body?.error ?? `Update publication failed (${response.status})`, body?.code);
  }
}
