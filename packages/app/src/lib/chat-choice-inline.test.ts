import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<div></div>");
Object.defineProperty(globalThis, "window", { configurable: true, value: dom.window });
Object.defineProperty(globalThis, "document", { configurable: true, value: dom.window.document });
const { renderChatChoiceInline } = await import("./chat-markdown");

function render(source: string) {
  const button = dom.window.document.createElement("button");
  button.innerHTML = renderChatChoiceInline(source);
  return button;
}

test("choice actions use the same inline emphasis and code as chat", () => {
  const button = render("*Turn the key* and **inspect** the `drive` ~~later~~");
  assert.equal(button.querySelector("em")?.textContent, "Turn the key");
  assert.equal(button.querySelector("strong")?.textContent, "inspect");
  assert.equal(button.querySelector("code")?.textContent, "drive");
  assert.equal(button.querySelector("del")?.textContent, "later");
  assert.equal(button.textContent, "Turn the key and inspect the drive later");
});

test("choice labels preserve literal Markdown when escaped or inside code", () => {
  const button = render("\\*literal stars\\* and `**literal code**` and snake_case");
  assert.equal(button.querySelectorAll("em, strong").length, 0);
  assert.equal(button.textContent, "*literal stars* and **literal code** and snake_case");
});

test("choice labels keep link and image text without nested interactive markup", () => {
  const button = render("[**Read**](choice:secret) and ![portrait](https://example.com/p.png) or <reader@example.com>");
  assert.equal(button.querySelector("strong")?.textContent, "Read");
  assert.equal(button.textContent, "Read and portrait or reader@example.com");
  assert.equal(button.querySelectorAll("a, button, img, iframe, div, p").length, 0);
});

test("authored HTML stays literal and unsafe markup cannot enter a choice", () => {
  const button = render('<img src=x onerror="alert(1)"> <script>alert(2)</script> [Bad](javascript:alert(3))');
  assert.equal(button.querySelectorAll("img, script, a, button, iframe").length, 0);
  assert.ok(button.textContent?.includes("<img src=x onerror="));
  assert.ok(button.textContent?.includes("<script>alert(2)</script>"));
  assert.ok(button.textContent?.includes("Bad"));
});
