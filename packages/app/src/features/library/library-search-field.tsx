import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLibrarySearchStore } from "@/stores/library-search";

export function LibrarySearchField() {
  const { t } = useTranslation("library");
  const query = useLibrarySearchStore((state) => state.query);
  const setQuery = useLibrarySearchStore((state) => state.setQuery);
  const label = t("page.searchPlaceholder");

  return (
    <div className="library-overview-search" role="search">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
    </div>
  );
}
