import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import type { StateValidationAudit } from "@yumina/shared";
import { FailedDraftPreview, failedDraftText } from "../../../sandbox/extensions/state-update-guard/failed-draft";
import { StateGuardHistory } from "../../../sandbox/extensions/state-update-guard/details";

const audit: StateValidationAudit = { version: 1, attemptId: "failed", path: "send", outcome: "failed", model: "custom/fixture", apiKeyTier: "byok", startedAt: "2026-11-11T10:00:00Z", baselineFingerprint: "fixture", diagnostics: ["correction_timeout"], parsedCount: 0, repaired: false, correctionCount: 1, usageLogIds: [], committed: false,
  originalRaw: '<think>Private reasoning.</think>\nThe stranger waits. <img src=x onerror="alert(1)">\n[energy: subtract 2]\n<choices>["Accept", "Decline"]</choices>\n<yumina-state version="1" status="updated" count="1" />',
};

test("failed replies expose only read-only prose, without commands, choices, HTML or state mutation", () => {
  const before = structuredClone(audit);
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(FailedDraftPreview, { audit })));
  try {
    const preview = dom.window.document.querySelector('section[aria-label="Uncommitted reply"]');
    assert.ok(preview);
    assert.match(preview.textContent!, /not added to the story.*updates were not applied/);
    assert.match(preview.querySelector("pre")!.textContent!, /The stranger waits/);
    assert.doesNotMatch(preview.querySelector("pre")!.textContent!, /energy|choices|Accept|Decline|yumina-state|Private reasoning/);
    assert.equal(preview.querySelectorAll("button,a,input,textarea,select,img,script,iframe").length, 0);
    assert.deepEqual(audit, before);
  } finally { dom.window.close(); }
});

test("draft text is escaped by React rather than interpreted as HTML", () => {
  const raw = { ...audit, originalRaw: 'The sign says &lt;script&gt;alert(1)&lt;/script&gt; and <unknown>wait</unknown>.' };
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(FailedDraftPreview, { audit: raw })));
  try {
    assert.equal(dom.window.document.querySelectorAll("script,img,unknown").length, 0);
    assert.match(dom.window.document.querySelector("pre")!.textContent!, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  } finally { dom.window.close(); }
});

test("structured failed replies show narration without exposing state or actionable choices", () => {
  const value = { ...audit, originalRaw: JSON.stringify({ narrative: 'The stranger waits.', choices: ['Accept'], status: 'updated', stateChanges: [{ variableId: 'energy', operation: 'set', value: 500 }] }) };
  assert.equal(failedDraftText(value), 'The stranger waits.');
  assert.equal(failedDraftText({ ...audit, originalRaw: '{"narrative":"Invalid \\q", "stateChanges":[' }), null, "never fall back to displaying a broken JSON state batch");
});

test("accepted, in-flight and empty drafts never appear as failed recovery", () => {
  for (const patch of [{ committed: true }, { outcome: "valid-updates" }, { outcome: "explicit-none" }, { outcome: "validating" }, { outcome: "repairing" }, { originalRaw: "" }]) {
    assert.equal(failedDraftText({ ...audit, ...patch } as StateValidationAudit), null);
  }
});

test("settings show the latest failed draft, not an older failure after success", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "React");
  Object.defineProperty(globalThis, "React", { configurable: true, value: React });
  try {
    const render = (records: StateValidationAudit[]) => renderToStaticMarkup(React.createElement(StateGuardHistory, { records }, React.createElement('p', null, 'Correction settings')));
    assert.match(render([audit]), /Uncommitted reply/);
    assert.doesNotMatch(render([audit, { ...audit, attemptId: 'success', startedAt: '2026-11-11T11:00:00Z', outcome: 'explicit-none', committed: true }]), /Uncommitted reply/);
  } finally {
    if (previous) Object.defineProperty(globalThis, "React", previous); else Reflect.deleteProperty(globalThis, "React");
  }
});


test("read-only previews remove active three-field speaker and scene tags while retaining literal examples", () => {
  const originalRaw = [
    '[SPEAKER:Narrator:normal] The stranger waits.',
    '[SCENE:gate] [SPEAKER:Guard:angry] "Stay there."',
    '[Name:Witness:quiet] The witness nods.',
    'The sign reads "[SPEAKER:Literal:normal]".',
    'Inline example: `[SPEAKER:Inline:angry]` and `[SCENE:example]`.',
    '```text',
    '[SPEAKER:Code:normal]',
    '[SCENE:code-example]',
    '```',
    '\\[SPEAKER:Escaped:normal]',
  ].join("\n");
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(FailedDraftPreview, { audit: { ...audit, originalRaw } })));
  try {
    const preview = dom.window.document.querySelector("pre")!;
    assert.match(preview.textContent!, /The stranger waits/);
    assert.match(preview.textContent!, /"Stay there\."/);
    assert.match(preview.textContent!, /The witness nods/);
    assert.doesNotMatch(preview.textContent!, /\[(?:SPEAKER:(?:Narrator|Guard)|Name:Witness|SCENE:gate)[:\]]/i);
    for (const literal of ['[SPEAKER:Literal:normal]', '[SPEAKER:Inline:angry]', '[SCENE:example]', '[SPEAKER:Code:normal]', '[SCENE:code-example]', '\\[SPEAKER:Escaped:normal]']) {
      assert.ok(preview.textContent!.includes(literal), literal);
    }
    assert.equal(dom.window.document.querySelectorAll("button,a,input,textarea,select,img,script,iframe").length, 0);
  } finally { dom.window.close(); }
});
