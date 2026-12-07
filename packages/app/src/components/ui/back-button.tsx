import type { ButtonHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";

export function BackGlyph() {
  return (
    <svg className="back-glyph" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M12 5.5 4.75 12 12 18.5M5.5 12h13.75" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BackButton({ children, className = "", type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { t } = useTranslation("common");
  return (
    <button type={type} className={`site-back ${className}`} aria-label={children ? undefined : props.title || t("action.back")} {...props}>
      <BackGlyph />{children}
    </button>
  );
}
