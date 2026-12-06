import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { transform } from "sucrase";
import * as engine from "@yumina/engine";
import type { RootComponent } from "@yumina/engine";
import type { ToolCall } from "@/features/studio/lib/types";
import * as status from "../lib/status-visualizations";

const templateRoot = new URL("../../../../../../interfaces/vn/", import.meta.url);
const templates = Object.fromEntries(["status-data.ts", "status-view.tsx", "status-sheet.tsx", "status-gauge.tsx", "status-widgets.tsx", "status-layout.tsx"]
  .map(name => [name, readFileSync(new URL(name, templateRoot), "utf8")]));

function renderProposal(root: RootComponent, name: string, args: Record<string, unknown>) {
  const draft = {
    rootComponent: root, name: "Academy",
    variables: [{ id: "hp", name: "Health", type: "number", defaultValue: 25 }, { id: "internal", internal: true, defaultValue: 4 }],
  };
  const require = createRequire(import.meta.url);
  const mocked: Record<string, unknown> = {
    "@/stores/editor": { useEditorStore: (select: (state: { worldDraft: typeof draft }) => unknown) => select({ worldDraft: draft }) },
    "@yumina/engine": engine,
    "../lib/status-visualizations": status,
    "../lib/status-source-templates": { statusSourceTemplates: templates },
    "../../../../sandbox/chat/vn-status-view.js": {
      StatusView: (props: { classic: boolean; preview: boolean; variables: Record<string, unknown> }) =>
        createElement("output", { "data-native-stats": props.classic && props.preview }, JSON.stringify(props.variables)),
    },
    "./status-layout-preview": {
      StatusLayoutPreview: ({ root }: { root: RootComponent }) => createElement("output", { "data-sandbox-layout": true }, root.files["status-layout.tsx"]),
    },
  };
  const source = readFileSync(new URL("./status-proposal-preview.tsx", import.meta.url), "utf8");
  const output = { exports: {} as { StatusProposalPreview: ComponentType<{ toolCall: ToolCall }> } };
  new Function("require", "module", "exports", transform(source, { transforms: ["typescript", "jsx", "imports"], jsxRuntime: "automatic" }).code)(
    (id: string) => mocked[id] ?? require(id), output, output.exports,
  );
  return renderToStaticMarkup(createElement(output.exports.StatusProposalPreview, {
    toolCall: { id: "status-test", type: "function", function: { name, arguments: JSON.stringify(args) } },
  }));
}

test("Little Idot previews Classic config with native Stats without a VN stylesheet", () => {
  const root = { id: "classic", name: "Classic", interfaceId: "classic", entryFile: "index.tsx", updatedAt: "test", files: { "index.tsx": "" } } as const;
  const html = renderProposal(root, "write_custom_ui", { id: "status-config.ts", tsxCode: 'export const statusConfig = {"title":"Academy vitals","fields":[]};' });
  assert.match(html, /data-native-stats="true"/);
  assert.match(html, /Academy vitals/);
  assert.match(html, /hp.*25/);
  assert.doesNotMatch(html, /data-sandbox-layout|internal/);
});

test("Little Idot previews a VN edit against the current wrapper when the saved layout is missing", () => {
  const files: Record<string, string> = { ...engine.legacyStatusTemplates, "index.tsx": "" };
  delete files["status-layout.tsx"];
  const root: RootComponent = { id: "vn", name: "VN", interfaceId: "vn", entryFile: "index.tsx", updatedAt: "test", files };
  const html = renderProposal(root, "edit_status_visualization", { old_code: "function StatusLayout", new_code: "function ProposedStatusLayout" });
  assert.match(html, /data-sandbox-layout="true"/);
  assert.match(html, /function ProposedStatusLayout/);
  assert.doesNotMatch(html, /data-native-stats/);
  assert.equal(root.files["status-layout.tsx"], undefined);
});
