import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// ─── Boot-path DDL pins (2026-06-11 deploy failure) ─────────────────────────
// Both replicas crashed at startup when the ensure* DDL suite ran before the
// port bind: even a no-op ALTER TABLE needs an ACCESS EXCLUSIVE lock it cannot
// get while the previous deployment is still serving the same tables, the
// role-level lock_timeout turned the wait into a throw, and the healthcheck
// never saw a port. These pins keep DDL out of the main startup path.

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "index.ts"), "utf8");
const startIdx = src.indexOf("async function start()");
const startBody = src.slice(startIdx, src.indexOf("\nstart();", startIdx));

test("hosted startup never awaits ensure* DDL directly", async () => {
  const { parse } = await import("@babel/parser");
  const start = parse(src, { sourceType: "module", plugins: ["typescript"] }).program.body
    .find(node => node.type === "FunctionDeclaration" && node.id?.name === "start");
  assert.ok(start, "start() missing");
  const awaited: string[] = [];
  const visit = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const node = value as Record<string, unknown>;
    if (node.type === "IfStatement") {
      const condition = node.test as { start: number; end: number };
      const expression = src.slice(condition.start, condition.end);
      if (expression === "!env.DATABASE_URL" || expression === 'edition.name === "local"') {
        visit(node.alternate);
        return;
      }
    }
    if (node.type === "AwaitExpression") {
      const argument = node.argument as { type: string; callee?: { type: string; name?: string } };
      if (argument.type === "CallExpression" && argument.callee?.type === "Identifier" && argument.callee.name?.startsWith("ensure")) {
        awaited.push(argument.callee.name);
      }
    }
    Object.values(node).forEach(visit);
  };
  visit(start);
  assert.deepEqual(awaited, [], "Hosted DDL must stay in scheduleSchemaSelfHeal");
});

test("the heal is scheduled only after the port is bound", () => {
  const serveIdx = startBody.indexOf("serve(");
  const healIdx = startBody.indexOf("scheduleSchemaSelfHeal()");
  assert.ok(serveIdx >= 0, "serve() call missing from start()");
  assert.ok(healIdx > serveIdx, "scheduleSchemaSelfHeal() must come after serve() so healthchecks pass first");
});

test("PGlite (embedded, empty-start) still heals synchronously before serving", () => {
  assert.match(
    startBody,
    // An empty embedded database first gets its schema (db/bootstrap-pglite.ts),
    // then the self-heal suite runs synchronously before the port is bound.
    /if \(!env\.DATABASE_URL\) \{[\s\S]*?await bootstrapPgliteSchema\(\);\s*await runSchemaSelfHealOnce\(\);/,
    "the embedded-DB path must create its tables before the first request",
  );
});

test("the ensure suite lives in runSchemaSelfHealOnce and is retried, never fatal", () => {
  const healOnce = src.slice(src.indexOf("async function runSchemaSelfHealOnce"));
  assert.match(healOnce.slice(0, 1200), /await ensureTables\(\);/);
  const scheduler = src.slice(src.indexOf("function scheduleSchemaSelfHeal"));
  assert.match(scheduler.slice(0, 1600), /captureServerError\("startupSelfHeal"/, "final failure must be telemetered, not thrown");
  assert.match(scheduler.slice(0, 1600), /\.unref\(\)/, "retry timers must not keep a draining process alive");
});
