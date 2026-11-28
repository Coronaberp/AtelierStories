import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { transform } from "sucrase";
import test, { after, beforeEach } from "node:test";
import { createServer } from "vite";
import type { Message, SessionData } from "./chat";

const originalFetch = globalThis.fetch;
const appRoot = fileURLToPath(new URL("../..", import.meta.url));
const stubs: Record<string, string> = {
  "@/lib/auth-guard": "export function handleAuthLoss() {}",
  "@/lib/feedback": "export const feedback = { notice() {}, error() {}, warning() {} };",
  "@/lib/i18n": "export default { t: (key, options) => options?.defaultValue ?? key, language: 'en' };",
  "./i18n": "export default { t: (key, options) => options?.defaultValue ?? key, language: 'en' };",
  "@/lib/sse": "export const starts = []; export function connectSSE(url, options) { const controller = new AbortController(); starts.push({ url, options, controller }); return controller; }",
};
const vite = await createServer({
  root: appRoot, configFile: false, envFile: false, appType: "custom", logLevel: "silent",
  server: { middlewareMode: true, watch: null },
  resolve: { alias: { "@": `${appRoot}/src`, "@yumina/engine": `${appRoot}/../engine/src/index.ts` } },
  plugins: [{
    name: "chat-history-test-stubs", enforce: "pre",
    resolveId(id) {
      const key = Object.keys(stubs).find(key => key === id || (key.startsWith("@/") && id === key.replace("@", `${appRoot}/src`)));
      return key ? `\0chat-history-test:${key}` : null;
    },
    load(id) { return id.startsWith("\0chat-history-test:") ? stubs[id.slice("\0chat-history-test:".length)] : null; },
  }],
});
const { useChatStore: store } = await vite.ssrLoadModule("/src/stores/chat.ts") as typeof import("./chat");
const history = await vite.ssrLoadModule("/src/lib/session-history-operations.ts") as typeof import("../lib/session-history-operations");
const { starts } = await vite.ssrLoadModule("@/lib/sse") as { starts: Array<{ url: string; controller: AbortController; options: { body: Record<string, unknown>; callbacks: { onDone: (data: Record<string, unknown>) => void } } }> };
const session: SessionData = { id: "history-session", worldId: "world", state: { variables: {} }, createdAt: "", updatedAt: "" };
const reply: Message = { id: "reply", sessionId: session.id, role: "assistant", status: "complete", content: "Original reply", createdAt: "" };

beforeEach(() => {
  store.setState({ abortController: null });
  store.getState().stopGeneration();
  starts.length = 0;
  store.setState({ session, messages: [reply], gameState: { hp: 9 }, storyProgress: { status: "playing" }, isStreaming: false, readOnly: false, modelFallback: null, refreshMessages: async () => true });
});
after(async () => { globalThis.fetch = originalFetch; await vite.close(); });

for (const action of ["regenerate", "continue"] as const) {
  for (const directions of [undefined, "Keep the reply quiet."]) {
    test(`${action} sends ${directions ? "optional directions" : "an empty command"}`, async () => {
      if (action === "regenerate") store.getState().regenerateMessage(reply.id, "model", undefined, directions);
      else store.getState().continueLastMessage("model", undefined, directions);
      await history.whenSessionHistorySettled(session.id);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(starts.length, 1);
      assert.equal(starts[0]!.options.body.directions, directions);
      if (action === "continue") assert.equal(starts[0]!.options.body.continue, true);
      store.getState().stopGeneration();
    });
  }
}

for (const action of ["send", "regenerate", "continue"] as const) {
  test(`${action} waits for accepted revert before opening generation`, async () => {
    let complete!: (response: Response) => void;
    globalThis.fetch = async () => new Promise(resolve => { complete = resolve; });
    const reverting = store.getState().revertLastExchange();
    const state = store.getState();
    if (action === "send") state.sendMessage("Next move", "model");
    else if (action === "regenerate") state.regenerateMessage(reply.id, "model");
    else state.continueLastMessage("model");
    await Promise.resolve();
    assert.equal(starts.length, 0);
    complete(Response.json({ data: { messages: [reply], state: { variables: { hp: 4 } } } }));
    await reverting;
    await history.whenSessionHistorySettled(session.id);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(starts.length, 1);
    assert.equal(store.getState().gameState.hp, 4);
    if (action === "send") {
      starts[0]!.options.callbacks.onDone({ userMessageId: "saved-user", messageId: "new-reply", content: "Next answer", state: { variables: { hp: 4 } } });
      assert.deepEqual(store.getState().messages.map(message => [message.role, message.content]), [
        ["assistant", "Original reply"], ["user", "Next move"], ["assistant", "Next answer"],
      ]);
    }
    store.getState().abortController?.abort();
  });
}

test("Stop while a history write is pending never opens a stream later", async context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let release!: () => void;
  const pending = history.withSessionHistoryMutation(session.id, () => new Promise<void>(resolve => { release = resolve; }));
  globalThis.fetch = async () => Response.json({ data: { messages: [reply] } });
  store.getState().continueLastMessage("model");
  store.getState().stopGeneration();
  await Promise.resolve();
  release();
  await pending;
  await history.whenSessionHistorySettled(session.id);
  await Promise.resolve();
  assert.equal(starts.length, 0);
  assert.equal(store.getState().isStreaming, false);
});

for (const targeted of [false, true]) {
  test(`late ${targeted ? "targeted" : "last-exchange"} revert cannot overwrite another session`, async () => {
    let complete!: (response: Response) => void;
    globalThis.fetch = async () => new Promise(resolve => { complete = resolve; });
    const reverting = targeted ? store.getState().revertToMessage(reply.id) : store.getState().revertLastExchange();
    await Promise.resolve();
    const other = [{ ...reply, id: "other-reply", sessionId: "other" }];
    store.setState({ session: { ...session, id: "other" }, messages: other });
    complete(Response.json({ data: { messages: [reply], state: { variables: { hp: 1 } } } }));
    await reverting;
    assert.equal(store.getState().messages, other);
    assert.equal(store.getState().gameState.hp, 9);
  });
}

function editMessage(messageId: string, content: string): Promise<boolean> {
  const source = readFileSync(new URL("../features/chat/world-renderer.tsx", import.meta.url), "utf8");
  const start = source.indexOf('        case "editMessage": {');
  const end = source.indexOf('        case "deleteMessage": {', start);
  assert.ok(start >= 0 && end > start);
  const code = transform(`switch ("editMessage") { ${source.slice(start, end)} }`, { transforms: ["typescript"] }).code;
  return new Function("args", "sessionIdRef", "useChatStore", "withSessionHistoryMutation", "isPendingMessageId", "apiBase", code)(
    [messageId, content], { current: session.id }, store, history.withSessionHistoryMutation, () => false, "",
  );
}

for (const stopped of [false, true]) {
  test(`a pending user edit ${stopped ? "does not restart generation after Stop" : "regenerates after its own write barrier settles"}`, async context => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const userMessage: Message = { ...reply, id: "player", role: "user", content: "Old move" };
    store.setState({ messages: [userMessage, reply] });
    let complete!: (response: Response) => void;
    globalThis.fetch = async () => new Promise(resolve => { complete = resolve; });
    const editing = editMessage(userMessage.id, "Edited move");
    if (stopped) {
      store.getState().continueLastMessage("model");
      store.getState().stopGeneration();
    }
    await Promise.resolve();
    complete(Response.json({ data: { ...userMessage, content: "Edited move" } }));
    assert.equal(await editing, true);
    await history.whenSessionHistorySettled(session.id);
    await Promise.resolve();
    assert.equal(starts.length, stopped ? 0 : 1);
    assert.equal(store.getState().isStreaming, !stopped);
    store.getState().abortController?.abort();
  });
}
