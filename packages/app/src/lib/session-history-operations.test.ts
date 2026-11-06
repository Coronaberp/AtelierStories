import test from "node:test";
import assert from "node:assert/strict";
import { afterSessionHistory, whenSessionHistorySettled, withSessionHistoryMutation } from "./session-history-operations";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("generation waits for accepted history writes while other sessions stay independent", async () => {
  const gate = deferred();
  const events: string[] = [];
  const mutation = withSessionHistoryMutation("s1", async () => { events.push("delete"); await gate.promise; });
  const running = new AbortController();
  const waiting = afterSessionHistory("s1", () => { events.push("generate"); return running; });
  afterSessionHistory("other", () => { events.push("other"); return new AbortController(); });
  await Promise.resolve();
  assert.deepEqual(events, ["other", "delete"]);
  gate.resolve();
  await mutation;
  await whenSessionHistorySettled("s1");
  await Promise.resolve();
  assert.deepEqual(events, ["other", "delete", "generate"]);
  waiting.abort();
  assert.equal(running.signal.aborted, true);
});

test("Stop during history preflight never starts generation after the write", async () => {
  const gate = deferred();
  let started = false;
  const mutation = withSessionHistoryMutation("stopped", () => gate.promise);
  const waiting = afterSessionHistory("stopped", () => { started = true; return new AbortController(); });
  waiting.abort();
  gate.resolve();
  await mutation;
  await whenSessionHistorySettled("stopped");
  await Promise.resolve();
  assert.equal(started, false);
});

test("failed writes release the barrier and writes registered while draining are awaited", async () => {
  await assert.rejects(withSessionHistoryMutation("failed", async () => { throw new Error("offline"); }), /offline/);
  await whenSessionHistorySettled("failed");
  const gate = deferred();
  let settled = false;
  const first = withSessionHistoryMutation("growing", async () => {
    void withSessionHistoryMutation("growing", () => gate.promise);
  });
  const barrier = whenSessionHistorySettled("growing").then(() => { settled = true; });
  await first;
  await Promise.resolve();
  assert.equal(settled, false);
  gate.resolve();
  await barrier;
  assert.equal(settled, true);
});

test("a synchronous failure cleans up and an idle session starts immediately", async () => {
  await assert.rejects(withSessionHistoryMutation("sync-failure", () => { throw new Error("bad write"); }), /bad write/);
  await whenSessionHistorySettled("sync-failure");
  let started = false;
  const controller = new AbortController();
  assert.equal(afterSessionHistory("sync-failure", () => { started = true; return controller; }), controller);
  assert.equal(started, true);
});

test("Stop triggered synchronously during start aborts the running controller", async () => {
  const gate = deferred();
  const mutation = withSessionHistoryMutation("handoff", () => gate.promise);
  const running = new AbortController();
  const waiting = afterSessionHistory("handoff", () => { waiting.abort(); return running; });
  gate.resolve();
  await mutation;
  await whenSessionHistorySettled("handoff");
  await Promise.resolve();
  assert.equal(running.signal.aborted, true);
});
