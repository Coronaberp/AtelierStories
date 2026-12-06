import { useEditorStore } from "@/stores/editor";
import { installStatusLayoutFiles, isVnInterface, upgradeStatusFiles } from "@yumina/engine";
import { readStatusConfig, initialStatusConfig, STATUS_CONFIG_FILE, STATUS_LAYOUT_FILE } from "../lib/status-visualizations";
import { StatusLayoutPreview } from "./status-layout-preview";
import { StatusView } from "../../../../sandbox/chat/vn-status-view.js";
import { statusSourceTemplates } from "../lib/status-source-templates";
import type { ToolCall } from "@/features/studio/lib/types";

/** Show an uncommitted layout in the read-only sandbox before approving it. */
export function StatusProposalPreview({ toolCall }: { toolCall: ToolCall }) {
  const draft = useEditorStore(state => state.worldDraft);
  const root = draft.rootComponent;
  if (!root) return null;
  try {
    const args = JSON.parse(toolCall.function.arguments);
    const name = toolCall.function.name;
    const id = name.endsWith("status_visualization") ? STATUS_LAYOUT_FILE : args.id ?? args.file;
    if (id !== STATUS_CONFIG_FILE && id !== STATUS_LAYOUT_FILE) return null;
    const currentFiles = id === STATUS_LAYOUT_FILE
      ? installStatusLayoutFiles(upgradeStatusFiles(root.files, statusSourceTemplates), statusSourceTemplates)
      : root.files;
    const files = { ...currentFiles };
    if (typeof args.layoutCode === "string") files[id] = args.layoutCode;
    else if (typeof args.tsxCode === "string") files[id] = args.tsxCode;
    else if (typeof args.old_code === "string" && args.old_code && typeof args.new_code === "string" && files[id]?.includes(args.old_code)) files[id] = files[id].replace(args.old_code, args.new_code);
    const config = files[STATUS_CONFIG_FILE] ? readStatusConfig(files[STATUS_CONFIG_FILE]) : initialStatusConfig(draft.variables);
    const variables = Object.fromEntries(draft.variables.filter(variable => !variable.internal).map(variable => [variable.id, variable.defaultValue]));
    if (id === STATUS_CONFIG_FILE && !isVnInterface(root)) {
      return <section aria-label="Stats preview" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
        <h3 className="break-words border-b border-border px-4 py-3 text-lg font-semibold">{config.title}</h3>
        <div className="min-w-0 p-4"><StatusView config={config} variables={variables} preview classic /></div>
      </section>;
    }
    return <StatusLayoutPreview root={{ ...root, files }} config={config} variables={variables} templates={statusSourceTemplates} worldName={draft.name} />;
  } catch { return <p role="alert" className="text-xs text-destructive">This design could not be previewed. Ask the agent to repair it.</p>; }
}
