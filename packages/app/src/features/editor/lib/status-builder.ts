import type { Variable } from "@yumina/engine";
import type { StatusConfig } from "../../../../../../interfaces/vn/status-data";
import { fieldForVariable } from "./status-visualizations";

export function statusBuilderSelection(config: StatusConfig, categoryId: string, fieldId?: string) {
  const category = config.groups.find(group => group.id === categoryId) ?? config.groups[0]!;
  const fields = config.fields.filter(field => field.group === category.id);
  const selected = fields.find(field => field.id === fieldId) ?? fields[0];
  return { category, fields, selected };
}

/** Move/add only the requested field, preserving all other authored settings. */
export function applyStatusDrop(config: StatusConfig, variables: Variable[], active: string, over: string | null): StatusConfig {
  if (!over || active === over) return config;
  const target = over.startsWith("field:") ? config.fields.find(field => field.id === over.slice(6)) : undefined;
  const group = over.startsWith("category:") ? over.slice(9) : target?.group;
  if (!group || !config.groups.some(category => category.id === group)) return config;
  const fields = [...config.fields];
  if (active.startsWith("variable:")) {
    const variable = variables.find(item => item.id === active.slice(9) && !item.internal && item.enabled !== false);
    if (!variable) return config;
    const field = { ...fieldForVariable(variable), group };
    fields.splice(target ? fields.indexOf(target) : fields.length, 0, field);
  } else if (active.startsWith("field:")) {
    const from = fields.findIndex(field => field.id === active.slice(6));
    if (from < 0) return config;
    const field = fields[from];
    if (!target) {
      if (field.group === group) return config;
      fields[from] = { ...field, group };
    } else {
      const to = fields.indexOf(target);
      fields.splice(from, 1);
      fields.splice(to, 0, field.group === group ? field : { ...field, group });
    }
  } else return config;
  return { ...config, fields };
}

export function statusDesignPrompt(request: string, vn = true): string {
  const surface = vn ? "Preserve the VN Status sheet's Back and Close behavior." : "Configure the built-in Chat Stats through status-config.ts without changing the Chat interface.";
  return `Customize my player Status screen in UI options → Visualizations:\n\n${request.trim()}\n\nLoad the front-ui skill. Preserve live bindings, authored ranges, drag-and-drop controls, the current interface, and unrelated gameplay. Use a base-unit balance for denomination displays. Keep each relationship track hidden until the player has met every bound character, and render only the filtered config.fields. ${surface} Do not show source code. Briefly explain the visible changes in plain language.`;
}
