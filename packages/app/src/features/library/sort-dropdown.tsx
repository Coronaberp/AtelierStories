import { ArrowDownWideNarrow, ChevronDown, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

interface SortDropdownOption {
  value: string;
  label: string;
}

interface SortDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: SortDropdownOption[];
  compact?: boolean;
}

export function SortDropdown({ value, onChange, options, compact }: SortDropdownProps) {
  const { t } = useTranslation("library");
  const selected = options.find((o) => o.value === value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {compact ? (
          <button type="button" className="library-overview-action library-overview-sort" title={selected?.label}>
            <ArrowDownWideNarrow size={16} aria-hidden="true" />{t("sort.control")}
          </button>
        ) : (
          <button type="button" className="group flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-md px-1 text-[13px] font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <span className="text-[12px] font-normal text-muted-foreground">{t("sort.sortBy")}</span>
            {selected?.label ?? "Select"}
            <ChevronDown size={14} aria-hidden="true" className="text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[180px]">
        {options.map((opt) => (
          <DropdownMenuItem key={opt.value} role="menuitemradio" aria-checked={opt.value === value} onSelect={() => onChange(opt.value)} className="min-h-11 justify-between gap-4 text-[13px]">
            {opt.label}
            {opt.value === value && <Check size={14} className="text-primary" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
