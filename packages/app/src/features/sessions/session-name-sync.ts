/** A successful rename should also update the currently loaded chat, without
 * bringing the chat store into the library's initial bundle. */
export async function syncCurrentSessionName(sessionId: string, name: string | null): Promise<void> {
  const { useChatStore } = await import("@/stores/chat");
  useChatStore.setState((state) => state.session?.id === sessionId
    ? { session: { ...state.session, name } }
    : state);
}
