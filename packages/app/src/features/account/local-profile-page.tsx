import { BackButton } from "@/components/ui/back-button";
import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";

import { useTranslation } from "react-i18next";
import { AtelierBrand } from "@/components/layout/atelier-brand";
import { navigateBackSafely } from "@/lib/safe-back";
import { useUserProfileStore } from "@/stores/user-profile";
import { useFeature } from "@/edition/edition";
import type { Persona } from "@/stores/personas";
import { PersonaCarousel } from "@/features/personas/persona-carousel";
import { PersonaEditModal } from "@/features/personas/persona-edit-modal";
import { GlobalPrompts } from "@/features/configs/global-prompts";
import { ProfileIdentityHeader } from "./sections/profile-identity-header";
import { DiscoverViewPreference } from "./sections/discover-view-preference";
import { ProfileAiSettings } from "./sections/profile-ai-settings";
import { ExtensionsSection } from "./sections/extensions-section";
import { RecentlyPlayed } from "./sections/recently-played";

/**
 * `/app/profile` in the local (open-source) edition.
 *
 * The hosted profile with the platform removed: no wall, followers, badges,
 * ledger or stats — but the same own-account sections, in the same order,
 * rendered by the same components (features/account/sections): the avatar
 * and display name, AI Settings, personas, extensions, recently played and
 * custom prompts. Each section already hides its hosted bits behind
 * `useFeature(...)` and the edition slots.
 */
export function LocalProfilePage() {
  const router = useRouter();
  const { t } = useTranslation("profile");
  const { fetchProfile } = useUserProfileStore();
  const hasExtensions = useFeature("extensions");
  const [editingPersona, setEditingPersona] = useState<Persona | null | undefined>(undefined);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  return (
    <div data-scroll-restoration-id="profile-main" className="local-profile-page h-full overflow-y-auto">
      <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-background/95 px-4 pb-2 pt-[max(0.5rem,var(--mobile-safe-top))] backdrop-blur sm:px-8 md:hidden">
        <BackButton
          type="button"
          onClick={() => navigateBackSafely(router.history)}
        >
          {t("page.back")}
        </BackButton>
        <AtelierBrand />
      </div>
      <PersonaEditModal
        isOpen={editingPersona !== undefined}
        onClose={() => setEditingPersona(undefined)}
        persona={editingPersona ?? null}
      />

      <div className="profile-page-content mx-auto w-full max-w-[1000px] px-4 pb-8 pt-5 sm:px-8 md:py-10">
        {/* 0. Avatar + display name */}
        <ProfileIdentityHeader />

        {/* Sections stacked in the hosted order, minus the platform ones. */}
        <div className="profile-sections space-y-10 pb-20">
          <DiscoverViewPreference />
          {/* 1. AI Settings (no plan / wallet block without billing) */}
          <ProfileAiSettings />

          {/* 2. Personas */}
          <PersonaCarousel onEdit={(persona) => setEditingPersona(persona)} />

          {/* 3. Extensions */}
          {hasExtensions && <ExtensionsSection />}

          {/* 4. Recently Played (from this user's own sessions) */}
          <RecentlyPlayed />

          {/* 5. Custom Prompts */}
          <GlobalPrompts />
        </div>
      </div>
    </div>
  );
}
