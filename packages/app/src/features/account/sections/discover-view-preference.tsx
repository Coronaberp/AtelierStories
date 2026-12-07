import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { useUserProfileStore } from "@/stores/user-profile";

const api = import.meta.env.VITE_API_URL || "";

export function DiscoverViewPreference() {
  const { t } = useTranslation("discovery");
  const profile = useUserProfileStore(state => state.profile);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const enabled = profile?.preferences.newDiscoverCardView !== false;

  async function save(next: boolean) {
    if (!profile || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const response = await fetch(`${api}/api/users/me`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: { newDiscoverCardView: next } }),
      });
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (data?.id !== profile.id || data.preferences?.newDiscoverCardView !== next) throw new Error();
      const store = useUserProfileStore.getState();
      if (store.profile?.id === profile.id) store.acceptProfile({ preferences: data.preferences });
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="discover-preference-heading">
      <h2 id="discover-preference-heading" className="mb-3 text-lg font-bold text-main">{t("pageTitle")}</h2>
      <div className="rounded-2xl border border-border px-4 py-3">
        <label htmlFor="new-discover-card-view" className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span>
            <span id="discover-preference-name" className="block text-sm font-semibold text-main">{t("newCardView")}</span>
            <span id="discover-preference-description" className="mt-1 block text-sm text-sub">{t("cardViewDescription")}</span>
          </span>
          <Checkbox id="new-discover-card-view" role="switch" checked={enabled} disabled={!profile || saving}
            aria-labelledby="discover-preference-name" aria-describedby="discover-preference-description"
            onCheckedChange={checked => void save(checked === true)} className="h-5 w-5" />
        </label>
        {failed && <p role="alert" className="mt-2 text-sm text-destructive">{t("cardViewSaveError")}</p>}
      </div>
    </section>
  );
}
