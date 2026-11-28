/** Shared by the picker and shell so a saved scene remains the selected scene. */
export const ATELIER_WALLPAPERS = [
  {
    id: "atelier-night",
    image: "/atelier/anime-landscape-banner-v2.webp",
    translationKey: "atelierNight",
    label: "Castle Nocturne",
    description: "A distant castle under sweeping stars and autumn branches.",
  },
  {
    id: "academy-rain",
    image: "/atelier/anime-academy-rain-v2.webp",
    translationKey: "academyRain",
    label: "Academy After Rain",
    description: "A quiet library, rain-streaked windows and a place to write.",
  },
  {
    id: "shrine-dusk",
    image: "/atelier/anime-shrine-dusk-v2.webp",
    translationKey: "shrineDusk",
    label: "Shrine at Dusk",
    description: "Red torii, wet stone steps and the first lanterns of evening.",
  },
  {
    id: "story-observatory",
    image: "/atelier/anime-observatory-v2.webp",
    translationKey: "storyObservatory",
    label: "The Story Observatory",
    description: "Books, a brass telescope and an open sky full of possibilities.",
  },
  {
    id: "canal-lanterns",
    image: "/atelier/anime-canal-lanterns-v2.webp",
    translationKey: "canalLanterns",
    label: "Lanterns on the Canal",
    description: "A footbridge, timber houses and blue water beneath a peach evening sky.",
  },
] as const;

export type AtelierWallpaperPreset = typeof ATELIER_WALLPAPERS[number]["id"];
export type WallpaperChoice = string;

const LEGACY_WALLPAPERS = {
  "starry-night": "/starry-night-bg.jpg",
  "library-canvas": "/libary-bg.jpg",
} as const;

function isLegacyWallpaperPreset(value: unknown): value is keyof typeof LEGACY_WALLPAPERS {
  return value === "starry-night" || value === "library-canvas";
}

export function isAtelierWallpaperPreset(value: unknown): value is AtelierWallpaperPreset {
  return ATELIER_WALLPAPERS.some((wallpaper) => wallpaper.id === value);
}

export function getWallpaperPresetSrc(choice: WallpaperChoice): string | undefined {
  if (isLegacyWallpaperPreset(choice)) return LEGACY_WALLPAPERS[choice];
  return ATELIER_WALLPAPERS.find((wallpaper) => wallpaper.id === choice)?.image;
}

export function normalizeWallpaperChoice(value: unknown, fallback: WallpaperChoice): WallpaperChoice {
  if (typeof value !== "string") return fallback;
  if (isAtelierWallpaperPreset(value) || isLegacyWallpaperPreset(value)) return value;
  if (value.startsWith("@asset:") || value.startsWith("http://") || value.startsWith("https://") || value.startsWith("/")) return value;
  return fallback;
}

/** Only redesigned pages migrate the old built-in paintings. Custom art stays intact. */
export function toAtelierWallpaperChoice(choice: WallpaperChoice): WallpaperChoice {
  return isLegacyWallpaperPreset(choice) ? "atelier-night" : choice;
}

export function normalizeAtelierWallpaperChoice(value: unknown, fallback: WallpaperChoice): WallpaperChoice {
  return toAtelierWallpaperChoice(normalizeWallpaperChoice(value, fallback));
}
