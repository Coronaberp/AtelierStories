import { useTranslation } from "react-i18next";
import { Star, Download, Check } from "lucide-react";
import type { ExtensionSummary } from "@yumina/shared";
import { useExtensionsStore } from "@/stores/extensions";
import { useFeature } from "@/edition/edition";
import { useExtensionPreview } from "./extension-preview-store";
import { ExtensionIcon } from "./extension-icon";
import { useLocalizedExtension } from "./use-localized-extension";

// Discover-grid card — mirrors the hub card chrome. Status badge + button state
// read the store's installState selector (not the frozen row) so an install
// elsewhere reflects here instantly.
export function ExtensionCard({ extension }: { extension: ExtensionSummary }) {
  const { t } = useTranslation("extensions");
  const localized = useLocalizedExtension(extension);
  const open = useExtensionPreview((s) => s.open);
  // Ratings and download counts are hosted marketplace metadata; the local
  // edition's first-party catalog has neither.
  const showsMarketplaceStats = useFeature("reviews");
  const status = useExtensionsStore(
    (s) => s.installState[extension.key] ?? extension.installState?.status ?? "not-installed",
  );

  return (
    <button
      onClick={() => open(extension, "overview")}
      className="extension-catalog-card group relative flex min-w-0 flex-col rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-gold/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      <div className="mb-3 flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-gold/25 bg-gradient-to-br from-gold/15 to-white/5">
          <ExtensionIcon name={extension.icon} className="h-6 w-6 text-gold" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold leading-snug text-main">{localized.name}</h3>
            {status === "installed" && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                <Check className="h-3 w-3" />
                {t("installedBadge")}
              </span>
            )}
          </div>
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-sub">{localized.shortDescription}</p>
        </div>
      </div>
      {showsMarketplaceStats && (
      <div className="mt-auto flex items-center gap-4 pt-2 text-xs text-white/55">
        <span className="flex items-center gap-1 text-gold">
          <Star className="h-3.5 w-3.5 fill-current" />
          {extension.stats.reviewCount > 0 ? extension.stats.averageRating.toFixed(1) : "—"}
        </span>
        <span className="flex items-center gap-1">
          <Download className="h-3.5 w-3.5" />
          {extension.stats.downloadCount}
        </span>
      </div>
      )}
    </button>
  );
}
