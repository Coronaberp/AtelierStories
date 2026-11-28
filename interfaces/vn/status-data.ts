export type StatusGroup = string;
export type StatusCategory = { id: string; label: string };
export const defaultStatusCategories: StatusCategory[] = [{ id: "overview", label: "Overview" }, { id: "character", label: "Character" }, { id: "inventory", label: "Inventory" }];
export type StatusFormat = "value" | "currency" | "bar" | "segments" | "badges" | "inventory" | "gauge" | "resource" | "chips" | "affinity" | "pips" | "xp-ring" | "scene";
export type StatusCurrency = { base: string; middle: string; high: string; middleValue: number; highValue: number; top?: { label: string; value: number } };
export const defaultStatusCurrency: StatusCurrency = { base: "bronze", middle: "silver", high: "gold", middleValue: 100, highValue: 100_000 };
export type StatusField = {
  id: string;
  label: string;
  variableId: string;
  /** Optional explicit owner for character stats whose variable ID is unrelated to their name. */
  characterId?: string;
  characterIds?: string[];
  path: string;
  group: StatusGroup;
  format: StatusFormat;
  currency?: StatusCurrency;
  icon: string;
  color: string;
  min: number;
  max: number;
  maxVariableId: string;
  maxPath: string;
  gaugeShape: "quarter" | "half" | "full";
  pipShape: "heart" | "star" | "diamond";
  pipCount: number;
  levelVariableId: string;
  levelPath: string;
  /** With affinity, the bound level is the authored standing and these are its score caps. */
  affinityCaps?: Record<string, number>;
  sceneIcon: "auto" | "field";
};
export type StatusConfig = { title: string; subtitle: string; accent: string; groups: StatusCategory[]; fields: StatusField[] };

const string = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;
const finite = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
export function statusColor(value: unknown, fallback = "#c8b17e"): string {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
}

export function normalizeStatusCurrency(value: unknown): StatusCurrency {
  const data = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const label = (key: "base" | "middle" | "high") => string(data[key]).trim().slice(0, 32) || defaultStatusCurrency[key];
  const rate = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) ? value : 0;
  const middle = rate(data.middleValue), high = rate(data.highValue);
  const middleValue = middle > 1 && middle < Number.MAX_SAFE_INTEGER ? middle : defaultStatusCurrency.middleValue;
  const highValue = high > middleValue ? high : Math.max(defaultStatusCurrency.highValue, middleValue + 1);
  const top = data.top && typeof data.top === "object" ? data.top as Record<string, unknown> : {};
  const topLabel = string(top.label).trim().slice(0, 32);
  const topValue = rate(top.value);
  return { base: label("base"), middle: label("middle"), high: label("high"), middleValue, highValue,
    ...(topLabel && topValue > highValue ? { top: { label: topLabel, value: topValue } } : {}) };
}

/** A field projects a balance; it never exchanges coins or rewrites state. */
export function formatStatusCurrency(value: unknown, options?: StatusCurrency): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const { base, middle, high, middleValue, highValue, top } = normalizeStatusCurrency(options);
  if (!Number.isSafeInteger(value)) return `${value} ${base}`;
  const magnitude = Math.abs(value);
  const absolute = top ? magnitude % top.value : magnitude;
  const major = Math.floor(absolute / highValue);
  const intermediate = Math.floor((absolute % highValue) / middleValue);
  const minor = (absolute % highValue) % middleValue;
  const amounts = [[top ? Math.floor(magnitude / top.value) : 0, top?.label ?? ""], [major, high], [intermediate, middle], [minor, base]] as const;
  return (value < 0 ? "−" : "") + (amounts.filter(([amount]) => amount > 0)
    .map(([amount, unit]) => `${amount.toLocaleString()} ${unit}`).join(" ") || `0 ${base}`);
}

type StatusCharacter = { id: string; names: string[] };
const normalizeOwner = (value: string) => value.trim().replace(/[-_\s]+/g, " ").toLowerCase();

/** This applies to real play. Creator previews can show every authored field. */
export function filterStatusByEncounter(config: StatusConfig, characters: StatusCharacter[], metIds: Iterable<string>): StatusConfig {
  const met = new Set(metIds);
  const names = characters.map(({ id, names }) => ({ id, matchers: [id, ...names].filter(Boolean).map(name => {
    const alias = normalizeOwner(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^\\p{L}\\p{N}])${alias}($|[^\\p{L}\\p{N}])`, "iu");
  }) }));
  const owners = (text: string) => names.filter(({ matchers }) => matchers.some(pattern => pattern.test(normalizeOwner(text)))).map(({ id }) => id);
  const allGroups = config.groups?.length ? config.groups : normalizeStatusConfig(config).groups;
  const groups = allGroups.filter(group => owners(`${group.id} ${group.label}`).every(id => met.has(id)));
  const groupFor = (field: StatusField) => field.group || allGroups[0]?.id;
  const fields = config.fields.filter(field => {
    const group = groups.find(group => group.id === groupFor(field));
    if (!group) return false;
    const explicit = [...(Array.isArray(field.characterIds) ? field.characterIds : []), ...(field.characterId ? [field.characterId] : [])];
    const ids = explicit.length ? explicit : [...new Set([
      ...owners(`${field.variableId} ${field.path} ${field.label}`),
      ...owners(`${group.id} ${group.label}`),
    ])];
    const groupReputation = /\b(?:reputation|standing|faction)\b/i.test(field.label ?? "");
    const relationship = field.format === "affinity" || /^rel(?:ationship)?s?[-_: ]/i.test(field.variableId)
      || /\b(?:affinity|relationship)\b/i.test(field.label)
      || (/^relationships?$/i.test(group.id) && !groupReputation);
    return (!relationship || ids.length > 0) && ids.every(id => met.has(id));
  });
  const remainingGroups = groups.filter(group => fields.some(field => groupFor(field) === group.id)
    || !config.fields.some(field => groupFor(field) === group.id));
  return { ...config, fields, groups: remainingGroups };
}

/** Data only. Imported card configuration never executes in the editor preview. */
export function normalizeStatusConfig(value: unknown): StatusConfig {
  const config = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const accent = statusColor(config.accent);
  const groups: StatusCategory[] = [];
  for (const value of Array.isArray(config.groups) ? config.groups.slice(0, 24) : defaultStatusCategories) {
    if (!value || typeof value !== "object") continue;
    const item = value as Record<string, unknown>;
    const id = string(item.id).trim().slice(0, 64);
    if (!id || groups.some(group => group.id === id)) continue;
    groups.push({ id, label: string(item.label, id).trim().slice(0, 80) || id });
  }
  if (!groups.length) groups.push(...defaultStatusCategories.map(group => ({ ...group })));
  const ids = new Set<string>();
  const fields = (Array.isArray(config.fields) ? config.fields : []).flatMap((value, index): StatusField[] => {
    if (!value || typeof value !== "object") return [];
    const field = value as Record<string, unknown>;
    let id = string(field.id, `field-${index}`);
    if (ids.has(id)) id = `${id}-${index}`;
    ids.add(id);
    const group = string(field.group, groups[0]!.id).trim().slice(0, 64) || groups[0]!.id;
    const format = ["currency", "bar", "segments", "badges", "inventory", "gauge", "resource", "chips", "affinity", "pips", "xp-ring", "scene"].includes(string(field.format)) ? field.format as StatusFormat : "value";
    if (!groups.some(category => category.id === group)) groups.push({ id: group, label: group[0]!.toUpperCase() + group.slice(1).replace(/[-_]/g, " ") });
    return [{
      id, label: string(field.label, "Value"), variableId: string(field.variableId), path: string(field.path),
      ...(typeof field.characterId === "string" && field.characterId ? { characterId: field.characterId } : {}),
      ...(Array.isArray(field.characterIds) ? { characterIds: field.characterIds.filter((id): id is string => typeof id === "string" && id.length > 0).slice(0, 12) } : {}),
      group,
      format,
      ...(format === "currency" || field.currency !== undefined ? { currency: normalizeStatusCurrency(field.currency) } : {}),
      icon: string(field.icon).slice(0, 8), color: statusColor(field.color, accent),
      min: finite(field.min, 0), max: finite(field.max, 100),
      maxVariableId: string(field.maxVariableId), maxPath: string(field.maxPath),
      gaugeShape: field.gaugeShape === "quarter" || field.gaugeShape === "full" ? field.gaugeShape : "half",
      pipShape: field.pipShape === "star" || field.pipShape === "diamond" ? field.pipShape : "heart",
      pipCount: Math.max(1, Math.min(20, Math.round(finite(field.pipCount, 10)))),
      levelVariableId: string(field.levelVariableId), levelPath: string(field.levelPath),
      ...(format === "affinity" && field.affinityCaps && typeof field.affinityCaps === "object" ? {
        affinityCaps: Object.fromEntries(Object.entries(field.affinityCaps).filter(([name, limit]) =>
          name.trim().length > 0 && typeof limit === "number" && Number.isFinite(limit) && limit > 0).slice(0, 32)),
      } : {}),
      sceneIcon: field.sceneIcon === "field" ? "field" : "auto",
    }];
  });
  return { title: string(config.title, "Status"), subtitle: string(config.subtitle, "Current state"), accent, groups, fields };
}

/** IDs are literal keys; an optional path selects a nested JSON property. */
export function statusValue(variables: Record<string, unknown>, variableId: string, path = ""): unknown {
  if (!Object.hasOwn(variables, variableId)) return undefined;
  let value: unknown = variables[variableId];
  for (const key of path.split(".").filter(Boolean)) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

export function statusRange(field: StatusField, variables: Record<string, unknown>) {
  const value = statusValue(variables, field.variableId, field.path);
  const bound = field.maxVariableId ? statusValue(variables, field.maxVariableId, field.maxPath) : field.max;
  const level = field.affinityCaps ? statusValue(variables, field.levelVariableId, field.levelPath) : undefined;
  const cap = typeof level === "string" && field.affinityCaps && Object.hasOwn(field.affinityCaps, level) ? field.affinityCaps[level] : undefined;
  const max = cap ?? finite(bound, field.max);
  const min = cap === undefined ? field.min : -cap;
  const numeric = typeof value === "number" && Number.isFinite(value) ? value : null;
  const percent = numeric === null || max <= min ? 0 : Math.max(0, Math.min(100, (numeric - min) / (max - min) * 100));
  return { value: numeric, min, max, percent, cap };
}

/** One meter: absolute magnitude fills pips; sign selects the fill color. */
export function statusPips(range: { value: number | null; min: number; max: number; percent: number }, pipCount: number) {
  const signed = range.min < 0 && range.max > 0;
  const count = Math.max(1, Math.min(20, Math.round(finite(pipCount, 10))));
  const value = range.value ?? 0;
  const negative = value < 0;
  const magnitude = signed ? Math.min(1, Math.abs(value) / Math.abs(negative ? range.min : range.max)) : range.percent / 100;
  const left = Math.floor(count / 2), right = count - left;
  return { signed, count, negative, filled: range.value === null ? 0 : Math.round(magnitude * count),
    // Compatibility for already authored layouts; the default widget uses one meter.
    left, right, negativeFilled: signed && negative ? Math.round(magnitude * left) : 0,
    positiveFilled: signed && !negative ? Math.round(magnitude * right) : 0,
  };
}

export function statusText(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function statusItems(value: unknown): Array<{ name: string; quantity?: string; icon?: string; expiring?: boolean }> {
  const item = (value: unknown, fallback: string) => {
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      const result: { name: string; quantity?: string; icon?: string; expiring?: boolean } = { name: statusText(record.name ?? record.label ?? fallback), quantity: record.quantity === undefined && record.count === undefined ? undefined : statusText(record.quantity ?? record.count) };
      if (typeof record.icon === "string") result.icon = record.icon.slice(0, 8);
      const remaining = record.remaining ?? record.expiresIn ?? record.turns;
      if (typeof remaining === "number" && Number.isFinite(remaining)) result.expiring = remaining <= 1;
      return result;
    }
    return { name: fallback || statusText(value), quantity: fallback ? statusText(value) : undefined };
  };
  if (Array.isArray(value)) return value.map((value, index) => item(value, typeof value === "object" ? `Item ${index + 1}` : ""));
  if (value && typeof value === "object") return Object.entries(value).filter(([, value]) => value !== false && value !== null).map(([name, value]) => item(value, name));
  if (typeof value === "string") return value.split(",").map(name => ({ name: name.trim() })).filter(item => item.name);
  return value === true ? [{ name: "Active" }] : [];
}
