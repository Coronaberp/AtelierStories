import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { visiblePlaytestVnPassage } from "../../../sandbox/chat/playtest-vn-passage";

test("the readable VN passage anchors to the assistant turn on screen", () => {
  const { window } = new JSDOM(`<main class="vn">
    <section class="vn-dialogue" aria-label="Current passage">
      <p class="vn-text">The clerk <em>looks up.</em></p>
      <div class="vn-progress-summary"><span>Turn 2 | Page 3 of 9</span></div>
    </section>
  </main>`);
  const host = window.document.querySelector("main")!;
  const dialogue = host.querySelector("section")!;
  Object.defineProperty(dialogue, "getClientRects", { value: () => [{ width: 100 }] });
  const messages = [
    { id: "opening", role: "assistant" },
    { id: "first-move", role: "user" },
    { id: "first-reply", role: "assistant" },
    { id: "latest-reply", role: "assistant" },
  ];
  assert.deepEqual(visiblePlaytestVnPassage(host, messages), {
    turnId: "first-reply",
    visibleText: "The clerk looks up.",
  });
  dialogue.setAttribute("inert", "");
  assert.equal(visiblePlaytestVnPassage(host, messages), null);
  window.close();
});
