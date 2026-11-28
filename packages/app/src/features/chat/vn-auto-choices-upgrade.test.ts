import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { upgradeVnAutoChoicesFiles } from "./vn-auto-choices-upgrade";

const current = readFileSync(new URL("../../../../../interfaces/vn/index.tsx", import.meta.url), "utf8");
const start = current.indexOf("  async function generateChoices() {");
const end = current.indexOf("  function choose(choice, approved = false) {", start);
const oldHandler = '  async function generateChoices() {\n    if (choiceRequest.current || api.readOnly || !choiceReady || availableChoices.length || !lastMessage?.id) return;\n  }\n\n';
const old = (current.slice(0, start) + oldHandler + current.slice(end))
  .replace('  const autoChoiceAttempt = React.useRef("");\n', "")
  .replace('  const choiceTarget = React.useRef("");', '  const choiceTarget = React.useRef(latestTurn);\n  choiceTarget.current = latestTurn;')
  .replace('  choiceTarget.current = `${latestTurn}:${lastMessage?.id || ""}`;\n', "")
  .replace('|| api.readOnly || !personaControl.ready', '|| api.readOnly || choiceRequest.current || !personaControl.ready')
  .replace('disabled={api.readOnly || !personaControl.ready || personaControl.saving} onClick={() => setPanel("composer")}', 'disabled={api.readOnly || generatingChoices || !personaControl.ready || personaControl.saving} onClick={() => setPanel("composer")}');

test("recognized saved VN receives the background choice handler without changing its other content", () => {
  const files = { "index.tsx": old };
  const upgraded = upgradeVnAutoChoicesFiles(files, current);
  assert.equal(upgraded["index.tsx"], current);
  assert.equal(upgradeVnAutoChoicesFiles(upgraded, current), upgraded);
});

test("unrecognized authored handlers are left untouched", () => {
  const files = { "index.tsx": old.replace("!choiceReady", "!myCustomGate") };
  assert.equal(upgradeVnAutoChoicesFiles(files, current), files);
});
