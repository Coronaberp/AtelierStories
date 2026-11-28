/** Guard-specific chrome, shared by the app dialog and the sandbox overlay. */
export const STATE_GUARD_STYLES = `
[data-guard-surface] {
  display: block;
  width: min(480px, calc(100vw - 32px));
  max-width: 100%;
  max-height: calc(100dvh - 32px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0;
  background: var(--color-card, #201d18);
  color: var(--color-card-foreground, #f0e5d4);
  border: 1px solid var(--color-border, #40382c);
  border-radius: 16px;
  box-shadow: 0 16px 60px rgb(0 0 0 / 40%);
}
/* The dialog itself receives initial focus; only interactive controls need a ring. */
[data-guard-surface]:focus { outline: none; }
[data-guard-surface] [data-guard-header] {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
  padding: 8px 58px 8px 20px;
}
[data-guard-surface] [data-guard-header]:has(.state-guard-close) { padding-right: 12px; }
[data-guard-surface] .state-guard-title { display: flex; align-items: center; gap: 10px; min-width: 0; }
[data-guard-surface] .state-guard-title > svg { width: 21px; height: 21px; flex: none; color: var(--color-primary, #d4c292); stroke-width: 1.7; }
[data-guard-surface] .state-guard-title h2 { margin: 0; padding: 0; border: 0; background: none; color: inherit; font-size: 18px; font-weight: 650; line-height: 1.3; }
[data-guard-surface] .state-guard-close { display: grid; flex: none; width: 44px; height: 44px; place-items: center; padding: 0; border: 0; border-radius: 10px; background: transparent; color: var(--color-muted-foreground, #c4b8a5); }
[data-guard-surface] .state-guard-close:hover { background: rgb(255 255 255 / 6%); color: var(--color-foreground, #f0e5d4); }
[data-guard-surface] .state-guard-close svg { width: 17px; height: 17px; }
[data-guard-surface] .state-guard-body { min-width: 0; padding: 2px 20px 14px; }
[data-guard-surface] .state-guard-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 6px 0 18px; }
[data-guard-surface] .state-guard-toggle-copy { min-width: 0; }
[data-guard-surface] .state-guard-label { margin: 0; color: var(--color-foreground, #f0e5d4); font-size: 14px; font-weight: 650; line-height: 1.4; }
[data-guard-surface] .state-guard-hint { margin: 5px 0 0; color: var(--color-muted-foreground, #c4b8a5); font-size: 12px; line-height: 1.55; }
[data-guard-surface] .state-guard-toggle { display: inline-flex; flex: none; align-items: center; justify-content: flex-end; gap: 9px; min-height: 44px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--color-muted-foreground, #c4b8a5); font-size: 12px; font-weight: 650; cursor: pointer; }
[data-guard-surface] .state-guard-toggle[aria-checked="true"] { color: var(--color-primary, #d4c292); }
[data-guard-surface] .state-guard-toggle:disabled { opacity: .5; cursor: default; }
[data-guard-surface] .state-guard-track { display: flex; align-items: center; width: 38px; height: 22px; padding: 3px; border: 1px solid var(--color-border, #40382c); border-radius: 99px; background: var(--color-background, #141312); }
[data-guard-surface] .state-guard-track > span { width: 14px; height: 14px; border-radius: 50%; background: var(--color-muted-foreground, #c4b8a5); transition: transform 150ms ease, background-color 150ms ease; }
[data-guard-surface] .state-guard-toggle[aria-checked="true"] .state-guard-track { border-color: var(--color-primary, #d4c292); background: var(--color-primary, #d4c292); }
[data-guard-surface] .state-guard-toggle[aria-checked="true"] .state-guard-track > span { transform: translateX(16px); background: var(--color-primary-foreground, #141312); }
[data-guard-surface] .state-guard-model { min-width: 0; margin: 0; padding: 16px 0 18px; border: 0; border-top: 1px solid var(--color-border, #40382c); }
[data-guard-surface] .state-guard-model:disabled { opacity: .5; }
[data-guard-surface] .state-guard-model-control { min-width: 0; margin-top: 9px; }
[data-guard-surface] .state-guard-model-control > button { width: 100%; min-height: 44px; min-width: 0; max-width: 100%; }
[data-guard-surface] .state-guard-billing { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
[data-guard-surface] .state-guard-history-link { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 4px 2px; border: 0; border-top: 1px solid var(--color-border, #40382c); border-radius: 0; background: transparent; color: var(--color-foreground, #f0e5d4); text-align: left; font-size: 13px; font-weight: 600; cursor: pointer; }
[data-guard-surface] .state-guard-history-link:hover { color: var(--color-primary, #d4c292); }
[data-guard-surface] .state-guard-history-link svg:first-child { color: var(--color-primary, #d4c292); }
[data-guard-surface] .state-guard-history-link svg:last-child { margin-left: auto; color: var(--color-muted-foreground, #c4b8a5); }
[data-guard-surface] :focus-visible { outline: 2px solid var(--color-ring, #d4c292); outline-offset: 2px; }
@media (max-width: 480px) {
  [data-guard-surface] [data-guard-header] { padding-left: 16px; }
  [data-guard-surface] .state-guard-body { padding-left: 16px; padding-right: 16px; }
  [data-guard-surface] .state-guard-toggle-row { gap: 12px; }
}
@media (prefers-reduced-motion: reduce) { [data-guard-surface] .state-guard-track > span { transition: none; } }
`;
