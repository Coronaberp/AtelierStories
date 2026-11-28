import { Children, useEffect, useRef, useState, type ButtonHTMLAttributes } from "react";
import { Trash2, MinusCircle, Eraser, KeyRound, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";

const HOLD_MS = 1200;

type Intent = "delete" | "remove" | "clear" | "revoke" | "forget" | "revert";
const icons = { delete: Trash2, remove: MinusCircle, clear: Eraser, revoke: KeyRound, forget: Eraser, revert: RotateCcw };
const copy = {
  en: { delete: "delete", remove: "remove", clear: "clear", revoke: "revoke", forget: "forget", revert: "revert", label: "Hold to $", active: "Keep holding to $", hint: "Hold for 1.2 seconds, or hold Space" },
  es: { delete: "eliminar", remove: "quitar", clear: "borrar", revoke: "revocar", forget: "olvidar", revert: "revertir", label: "Mantén para $", active: "Sigue pulsando para $", hint: "Mantén pulsado 1,2 segundos o mantén Espacio" },
  ja: { delete: "削除", remove: "取り除く", clear: "消去", revoke: "取り消す", forget: "忘れる", revert: "戻す", label: "長押しで$", active: "そのまま長押しで$", hint: "1.2秒長押し、またはスペースキーを長押し" },
  zh: { delete: "删除", remove: "移除", clear: "清除", revoke: "撤销", forget: "遗忘", revert: "恢复", label: "长按以$", active: "继续按住以$", hint: "长按 1.2 秒，或按住空格键" },
  "zh-Hant": { delete: "刪除", remove: "移除", clear: "清除", revoke: "撤銷", forget: "遺忘", revert: "還原", label: "長按以$", active: "繼續按住以$", hint: "長按 1.2 秒，或按住空白鍵" },
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  requireHold?: boolean;
  intent?: Intent;
  language?: string;
};

export function HoldToConfirm({ children, className, disabled, onClick, requireHold = true, intent = "delete", language, title, ...props }: Props) {
  const { i18n } = useTranslation("common", { useSuspense: false });
  const locale = (language || i18n.language || "en").toLowerCase();
  const strings = /^zh-(?:hant|tw|hk)/.test(locale) ? copy["zh-Hant"] : copy[locale.split("-")[0] as keyof typeof copy] || copy.en;
  const [holding, setHolding] = useState(false);
  const active = useRef<number | string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const authorizedClick = useRef(false);
  const parts = Children.toArray(children);
  const actionText = parts.filter(part => typeof part === "string").join(" ").trim();
  const compact = !actionText;
  const label = props["aria-label"] || title || actionText;
  const instruction = strings.label.replace("$", strings[intent]);
  const hint = holding ? strings.active.replace("$", strings[intent]) : strings.hint;
  const Icon = icons[intent];
  const face = compact && parts.length ? children : (
    <><Icon data-hold-icon="" aria-hidden="true" />{!compact && <span>{instruction}</span>}</>
  );

  function cancel() {
    clearTimeout(timer.current);
    active.current = null;
    setHolding(false);
  }

  useEffect(() => {
    if (!holding) return;
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
    };
  }, [holding]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { cancel(); }, [disabled, requireHold, label]);

  function start(button: HTMLButtonElement, input: number | string) {
    if (disabled || active.current !== null) return;
    active.current = input;
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      if (!button.isConnected || button.disabled || active.current !== input) return;
      authorizedClick.current = true;
      try { button.click(); } finally { authorizedClick.current = false; }
    }, HOLD_MS);
  }

  if (!requireHold) return <button type="button" {...props} className={className} disabled={disabled} title={title} onClick={onClick}>{children}</button>;
  return <button {...props} className={className} type="button" disabled={disabled} data-hold-confirm=""
    data-hold-default={!className || undefined}
    data-compact={compact || undefined} data-holding={holding || undefined}
    title={[label, hint].filter(Boolean).join(" · ")}
    aria-label={label ? instruction + " · " + label : instruction}
    aria-description={strings.hint}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0 || active.current !== null) return;
      event.stopPropagation();
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.dataset.holdPointer = "";
      event.currentTarget.setPointerCapture?.(event.pointerId);
      start(event.currentTarget, event.pointerId);
    }}
    onPointerMove={event => {
      if (active.current !== event.pointerId) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) cancel();
    }}
    onPointerUp={event => { if (active.current === event.pointerId) cancel(); }}
    onPointerCancel={cancel} onLostPointerCapture={cancel}
    onKeyDown={event => {
      delete event.currentTarget.dataset.holdPointer;
      if (event.key === "Escape") cancel();
      props.onKeyDown?.(event);
      if (event.defaultPrevented) return;
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) start(event.currentTarget, event.key);
    }}
    onKeyUp={event => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        if (active.current === event.key) cancel();
      }
    }}
    onBlur={event => { delete event.currentTarget.dataset.holdPointer; cancel(); props.onBlur?.(event); }}
    onContextMenu={event => event.preventDefault()}
    onClick={event => {
      event.stopPropagation();
      if (authorizedClick.current) onClick?.(event);
      else event.preventDefault();
    }}>
    <span className="hold-face" aria-hidden="true">{face}</span>
    <span className="hold-fill" aria-hidden="true" />
  </button>;
}
