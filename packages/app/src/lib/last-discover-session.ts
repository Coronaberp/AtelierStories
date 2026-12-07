// Only remember a confirmed visit. Administrative edits also change the server's updatedAt.
const key = (userId: string) => `atelier:last-open-session:${userId}`;

export function rememberSession(userId: string, sessionId: string) {
  try { localStorage.setItem(key(userId), sessionId); } catch { /* Storage may be disabled. */ }
}

export function lastOpenedSession(userId: string) {
  try { return localStorage.getItem(key(userId)); } catch { return null; }
}
