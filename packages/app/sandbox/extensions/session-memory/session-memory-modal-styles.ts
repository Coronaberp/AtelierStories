// Match the VN "Your choice" dialog inside the platform's isolated overlay.
// Shared by source interfaces and saved cards through SessionMemoryModal.
export const SESSION_MEMORY_MODAL_STYLES = `
.yumina-memory-dialog {
  --memory-gold: #c8b17e;
  --memory-cream: #eadfc9;
  --memory-border: #b69a6966;
  --color-white: var(--memory-cream);
  --color-primary: var(--memory-gold);
  --memory-top-inset: 72px;
  --memory-bottom-inset: 24px;
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  padding: calc(var(--memory-top-inset) + env(safe-area-inset-top, 0px)) 24px calc(var(--memory-bottom-inset) + env(safe-area-inset-bottom, 0px));
  color: var(--memory-cream);
  font-family: 'DejaVu Sans', 'Noto Sans', sans-serif;
  font-size: 16px;
  line-height: 1.5;
}
.yumina-memory-dialog *, .yumina-memory-dialog *::before, .yumina-memory-dialog *::after { box-sizing: border-box; }
.yumina-memory-backdrop { position: absolute; inset: 0; background: rgba(28, 22, 17, .76); }
.yumina-memory-surface {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(620px, 100%);
  min-width: 0;
  max-height: calc(100dvh - var(--memory-top-inset) - var(--memory-bottom-inset) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
  padding: 0;
  overflow: hidden;
  background: linear-gradient(135deg, #30261c, #231c16);
  border: 1px solid var(--memory-border);
  border-radius: 8px;
  box-shadow: 0 16px 60px #0005;
}
.yumina-memory-header { display:flex; align-items:center; justify-content:space-between; flex:none; }
.yumina-memory-heading { display: flex; align-items: center; gap: 12px; }
.yumina-memory-heading > svg { width: 24px; height: 24px; flex: none; color: var(--memory-gold); stroke-width: 1.3; }
.yumina-memory-heading h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0; font-size: 28px; font-weight: 400; line-height: 1.4; }
.yumina-memory-tabs { flex: none; padding: 0 0 20px; }
.yumina-memory-tabs > div { display: flex; flex-wrap: wrap; gap: 8px; }
.yumina-memory-content { min-height: 0; min-width: 0; flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; scroll-padding-block: 12px; scrollbar-width: thin; scrollbar-color: #b69a6966 transparent; }
.yumina-memory-footer { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-top: 24px; }
.yumina-memory-content, .yumina-memory-tabs, .yumina-memory-footer { padding: 12px 18px; }
.yumina-memory-select { min-width: 0; }
.yumina-memory-surface .yumina-memory-select-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-width: 0;
  padding: .5rem .75rem;
  border: 1px solid color-mix(in srgb, var(--memory-cream) 10%, transparent);
  border-radius: .5rem;
  background: rgb(0 0 0 / 20%);
  color: var(--memory-cream);
  font-size: .75rem;
  line-height: 1rem;
  text-align: left;
}
.yumina-memory-select-trigger:disabled { opacity: .4; }
.yumina-memory-select-trigger > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.yumina-memory-select-trigger > svg { width: 14px; height: 14px; flex: none; color: var(--memory-gold); transition: transform .15s ease; }
.yumina-memory-select-trigger[data-state="open"] > svg { transform: rotate(180deg); }
.yumina-memory-select-menu {
  z-index: 10001;
  width: max(var(--radix-dropdown-menu-trigger-width), 10rem);
  max-width: min(var(--radix-dropdown-menu-content-available-width), calc(100vw - 32px));
  max-height: min(16rem, var(--radix-dropdown-menu-content-available-height));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px;
  border: 1px solid var(--memory-border);
  border-radius: .5rem;
  background: #261f18;
  color: var(--memory-cream);
  box-shadow: 0 8px 24px #0006;
  font-size: .75rem;
  line-height: 1.25rem;
  scrollbar-width: thin;
}
.yumina-memory-select-option { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 2.125rem; padding: .375rem .5rem; border-radius: .375rem; outline: none; cursor: pointer; }
.yumina-memory-select-option > span:first-child { min-width: 0; overflow-wrap: anywhere; }
.yumina-memory-select-option[data-highlighted], .yumina-memory-select-option[data-state="checked"] { background: #ccaa6722; color: #f6e6c3; }
.yumina-memory-select-option[data-disabled] { opacity: .4; cursor: default; }
.yumina-memory-select-option [data-state="checked"] { flex: none; }
.yumina-memory-select-option svg { width: 14px; height: 14px; color: var(--memory-gold); }
.memory-setting-field { display: grid; min-width: 0; align-content: start; gap: .375rem; font-size: .75rem; line-height: 1rem; }
.yumina-memory-content { overflow-wrap: anywhere; }
@media (max-width: 640px) {
  .yumina-memory-dialog { --memory-top-inset: 16px; --memory-bottom-inset: 16px; padding-inline: 12px; }
  .yumina-memory-content { padding-inline: 14px; }
  .memory-journal [data-memory-advanced-settings] { padding: 10px; }
  .yumina-memory-select-option { min-height: 2.375rem; }
}

.memory-journal{display:grid;gap:12px;color:var(--color-foreground,#f0e5d4);min-width:0}
.memory-journal [role=tablist]{display:flex;flex-wrap:nowrap;align-items:stretch;gap:12px;overflow-x:auto;padding:0;border-bottom:1px solid var(--color-border,#40382c);scrollbar-width:thin}
.memory-journal [role=tablist] button{flex:none;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--color-muted-foreground,#c4b8a5);font-size:13px;padding:0 3px;min-height:44px;white-space:nowrap}
.memory-journal [role=tablist] button[aria-selected=true]{border-bottom-color:var(--color-primary);color:var(--color-primary);font-weight:700}
.memory-journal .memory-empty{display:flex;align-items:center;gap:16px;min-height:114px;padding:20px 8px}
.memory-empty svg{flex:none;color:var(--color-primary)}
.memory-empty h3{margin:0;font-size:18px;font-weight:600}
.memory-empty p,.memory-health p,.memory-count{margin:3px 0;color:var(--color-muted-foreground,#c4b8a5);font-size:13px}
.memory-journal .memory-settings{border-block:1px solid var(--color-border,#40382c);padding:0 2px}
.memory-settings>summary{display:flex;align-items:center;gap:8px;min-height:44px;font-size:13px}
.memory-settings>summary::after{content:"";margin-left:auto;width:7px;height:7px;border:solid currentColor;border-width:0 1px 1px 0;transform:rotate(45deg)}
.memory-settings[open]>summary::after{transform:rotate(225deg)}
.memory-settings[open]{padding-bottom:12px}
.memory-health{display:flex;align-items:center;justify-content:space-between;gap:12px}
.memory-health button{min-height:40px}
.memory-journal .memory-filters{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:7px}
.memory-journal .memory-filters :is(input,button){height:44px;font-size:13px;border:1px solid var(--color-border,#40382c);border-radius:7px;background:var(--color-background,#141312)}
.memory-journal :focus-visible{outline:2px solid var(--color-primary);outline-offset:-2px}
@media(max-width:640px){.memory-journal .memory-filters{grid-template-columns:1fr 1fr}.memory-filters input{grid-column:1/-1}.memory-journal [role=tablist]{gap:9px}.memory-health button{min-height:44px}}
.memory-tab-short{display:none}
@media(max-width:480px){.memory-journal [role=tablist]{justify-content:space-between;gap:2px}.memory-tab-full{display:none}.memory-tab-short{display:inline}.memory-journal [role=tablist] button{padding-inline:5px}}
`;
