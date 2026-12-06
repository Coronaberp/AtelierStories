import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { feedback } from "@/lib/feedback";
import { formatModelId } from "@yumina/shared";

type Selection = { source: "default" } | { source: "nsfw" } | { source: "profile"; profileId: string };
type Profile = { selection: Selection; label: string; model: string | null; reasoningEffort?: string };
type ProfileChoices = { selection: Selection | null; current: { model: string; label: string; reasoningEffort?: string } | null; profiles: Profile[] };
const apiBase = import.meta.env.VITE_API_URL || "";
const modelName = (model: string | null) => model === "codex/gpt-6.2-astra" ? "GPT-6.2 Astra" : model ? formatModelId(model) : "Configure a profile";

const effortLabel = (effort?: string) => effort ? ` · ${effort[0]?.toUpperCase()}${effort.slice(1)} reasoning` : "";

export function StudioProfilePicker({ refreshKey, disabled, onResolved }: {
  refreshKey?: string | null;
  disabled?: boolean;
  onResolved: (model: string | null, error: string | null) => void;
}) {
  const [choices, setChoices] = useState<ProfileChoices | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const response = await fetch(`${apiBase}/api/keys/studio-provider`, { credentials: "include" });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.data?.profiles)) throw new Error("Could not load agent profiles. Refresh AtelierStories and try again.");
        if (alive) {
          setChoices(payload.data);
          onResolved(payload.data.current?.model ?? null, payload.data.current ? null : "Choose a configured agent profile in the profile picker.");
        }
      } catch (error) {
        if (alive) onResolved(null, error instanceof Error ? error.message : "Could not load agent profiles.");
      }
    })();
    return () => { alive = false; };
  }, [refreshKey, onResolved]);

  const select = async (value: string) => {
    const profile = choices?.profiles.find(p => JSON.stringify(p.selection) === value);
    if (!profile || saving) return;
    setSaving(true);
    try {
      const response = await fetch(`${apiBase}/api/keys/studio-provider`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile.selection),
      });
      const payload = await response.json();
      if (!response.ok || !payload.data?.current) throw new Error(payload.error ?? "Could not save the agent profile.");
      setChoices(payload.data);
      onResolved(payload.data.current.model, null);
    } catch (error) {
      feedback.error(error instanceof Error ? error.message : "Could not save the agent profile.");
    } finally { setSaving(false); }
  };
  const current = choices?.current;
  const name = choices ? modelName(current?.model ?? null) : "Agent profile";
  const selected = JSON.stringify(choices?.selection ?? { source: "default" });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="idot-model" type="button" aria-label={`Agent profile · ${name}`}
          title={current ? `${current.label} · ${name}${effortLabel(current.reasoningEffort)}` : name}
          disabled={disabled || saving || !choices}>
          <i aria-hidden="true" /><span>{name}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" collisionPadding={10}
        aria-label="Agent profiles" className="w-64 max-w-[calc(100vw-20px)] max-h-[min(320px,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto">
        {choices?.profiles.map(profile => {
          const value = JSON.stringify(profile.selection);
          return <DropdownMenuItem key={value} role="menuitemradio" aria-checked={selected === value}
            onSelect={() => void select(value)} className="gap-3 px-3 py-2">
            <span className="flex min-w-0 flex-1 flex-col">
              <strong className="text-sm font-medium">{profile.label}</strong>
              <span className="text-xs text-muted-foreground">{modelName(profile.model)}{effortLabel(profile.reasoningEffort)}</span>
            </span>
            {selected === value && <Check size={16} className="text-primary" />}
          </DropdownMenuItem>;
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
