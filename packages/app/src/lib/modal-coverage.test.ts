import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

test("platform modal layers use the shared dialog surface", () => {
  const app = fileURLToPath(new URL("../../", import.meta.url));
  const bypasses: string[] = [];
  for (const root of ["src", "sandbox"]) {
    for (const file of readdirSync(join(app, root), { recursive: true, encoding: "utf8" })) {
      if (!file.endsWith(".tsx") || file.includes(".test.")) continue;
      const code = readFileSync(join(app, root, file), "utf8");
      const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      function visit(node: ts.Node) {
        if (ts.isJsxElement(node)) {
          const tag = node.openingElement;
          const opening = tag.getText();
          const fullScreenLayer = /className="[^"]*\bfixed inset-0\b/.test(opening) &&
            !opening.includes("data-editor-tour") && !file.endsWith("popup-done-page.tsx");
          const isModal = fullScreenLayer || tag.tagName.getText() === "dialog" || tag.attributes.properties.some(
            attr => ts.isJsxAttribute(attr) && attr.name.getText() === "aria-modal" && attr.initializer?.getText() === '"true"',
          );
          if (isModal && !node.getText().includes("<ModalSurface") &&
            !(ts.isJsxElement(node.parent) && node.parent.openingElement.tagName.getText() === "ModalSurface")) {
            bypasses.push(root + "/" + file);
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(tree);
    }
  }
  assert.deepEqual(bypasses, []);
});
