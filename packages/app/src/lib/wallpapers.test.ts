import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import {
  ATELIER_WALLPAPERS,
  getWallpaperPresetSrc,
  isAtelierWallpaperPreset,
  normalizeAtelierWallpaperChoice,
  normalizeWallpaperChoice,
  toAtelierWallpaperChoice,
} from "./wallpapers";

test("each anime scene is distinct, shipped, and survives preference normalization", () => {
  assert.equal(ATELIER_WALLPAPERS.length, 5);
  assert.equal(new Set(ATELIER_WALLPAPERS.map((item) => item.id)).size, 5);
  assert.equal(new Set(ATELIER_WALLPAPERS.map((item) => item.image)).size, 5);
  for (const scene of ATELIER_WALLPAPERS) {
    assert.ok(isAtelierWallpaperPreset(scene.id));
    assert.equal(normalizeWallpaperChoice(scene.id, "atelier-night"), scene.id);
    assert.equal(normalizeAtelierWallpaperChoice(scene.id, "atelier-night"), scene.id);
    assert.equal(toAtelierWallpaperChoice(scene.id), scene.id);
    assert.equal(getWallpaperPresetSrc(scene.id), scene.image);
    assert.ok(existsSync(new URL(`../../public${scene.image}`, import.meta.url)), scene.image);
  }
});

test("legacy artwork migrates only for the redesigned shell", () => {
  for (const legacy of ["starry-night", "library-canvas"]) {
    assert.equal(normalizeWallpaperChoice(legacy, "atelier-night"), legacy);
    assert.equal(normalizeAtelierWallpaperChoice(legacy, "atelier-night"), "atelier-night");
  }
  assert.equal(getWallpaperPresetSrc("starry-night"), "/starry-night-bg.jpg");
  assert.equal(getWallpaperPresetSrc("library-canvas"), "/libary-bg.jpg");
});

test("custom uploads and URLs remain unchanged; invalid preferences use the fallback", () => {
  for (const custom of ["@asset:asset-id", "/cdn/custom.webp", "https://example.test/wallpaper.webp", "http://example.test/art.png"]) {
    assert.equal(normalizeAtelierWallpaperChoice(custom, "atelier-night"), custom);
    assert.equal(getWallpaperPresetSrc(custom), undefined);
  }
  for (const invalid of [null, undefined, {}, 100, "", "missing-preset"]) {
    assert.equal(normalizeWallpaperChoice(invalid, "academy-rain"), "academy-rain");
  }
});
