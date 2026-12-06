import React from "react";
import { normalizeStatusConfig, statusRange, statusText } from "./status-data";
import { gaugeStyles } from "./status-gauge";
import { StatusWidget, widgetStyles } from "./status-widgets";

export const statusStyles = `
.vn-status-view {
  --status-accent: #c8b17e;
  --status-ink: var(--color-card-foreground, #e8dfcd);
  --status-muted: var(--color-muted-foreground, #bfb097);
  --status-rule: var(--color-border, #40382c);
  --status-value-size: .9375rem;
  container: story-status / inline-size;
  min-width: 0;
  color: var(--status-ink);
  font-family: Georgia, "Times New Roman", serif;
  line-height: 1.45;
}
.vn-status-view[data-status-classic] { font-family: inherit; }
.vn-status-subtitle { margin: 0 0 .5rem; color: var(--status-muted); font-size: .875rem; }
.vn-status-tabs {
  display: flex;
  align-items: stretch;
  gap: .25rem;
  min-width: 0;
  margin: 0 0 .375rem;
  border-bottom: 1px solid var(--status-rule);
  overflow-x: auto;
  scrollbar-width: thin;
}
.vn-status-tabs button {
  box-sizing: border-box;
  flex: 0 0 auto;
  min-height: 44px;
  max-width: 100%;
  min-width: 0;
  padding: .375rem .625rem !important;
  border: 0 !important;
  border-bottom: 2px solid transparent !important;
  background: transparent !important;
  color: var(--status-muted) !important;
  font-size: .875rem !important;
  font-weight: 600;
  line-height: 1.3;
  text-align: start;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.vn-status-tabs button[aria-selected=true] {
  border-bottom-color: var(--status-accent) !important;
  color: var(--status-ink) !important;
}
.vn-status-tabs button:focus-visible { outline: 2px solid var(--status-accent); outline-offset: -2px; }
.vn-status-view[data-wrap-status-tabs] .vn-status-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  row-gap: 0;
  overflow: visible;
}
.vn-status-view[data-wrap-status-tabs] .vn-status-tabs button { text-align: center; white-space: normal; }

.vn-status-fields { display: grid; grid-template-columns: minmax(0, 1fr); }
.vn-status-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: baseline;
  column-gap: .75rem;
  min-width: 0;
  padding: .625rem 0;
  border-bottom: 1px solid var(--status-rule);
  overflow-wrap: anywhere;
}
.vn-status-field:is([data-format=inventory], [data-format=chips], [data-format=badges], [data-format=pips]) {
  grid-column: 1 / -1;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  row-gap: .375rem;
}
.vn-status-field:is([data-format=gauge], [data-format=xp-ring]) { align-items: center; }
.vn-status-label {
  display: grid;
  grid-template-columns: .95rem minmax(0, 1fr);
  align-items: baseline;
  column-gap: .375rem;
  color: var(--status-muted);
  font-size: .875rem;
  font-weight: 600;
}
.vn-status-label > span:first-child { color: var(--field-color); text-align: center; }
.vn-status-reading { min-width: 0; text-align: end; }
.vn-status-field:is([data-format=inventory], [data-format=chips], [data-format=badges], [data-format=pips]) .vn-status-reading { text-align: start; }
.vn-status-value, .vn-status-ratio,
.vn-status-reading :is(.vn-status-currency, .vn-status-scene, .vn-status-gauge-value, .vn-status-meter > span) {
  color: var(--status-ink);
  font-size: var(--status-value-size);
  font-weight: 600;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
.vn-status-value { white-space: pre-wrap; }

.vn-status-reading .vn-status-meter {
  display: grid;
  grid-template: "value" auto "track" .3125rem / minmax(0, 1fr);
  row-gap: .3125rem;
}
.vn-status-reading .vn-status-meter::before { content: ""; grid-area: track; border-radius: 999px; background: var(--status-rule); }
.vn-status-reading .vn-status-meter :is(.vn-status-fill, .vn-status-trail) {
  position: static;
  grid-area: track;
  justify-self: start;
  min-width: 0;
  border-radius: 999px;
  background: var(--field-color);
}
.vn-status-reading .vn-status-meter > span { grid-area: value; }
.vn-status-reading .vn-status-scene {
  justify-content: flex-end;
  align-items: baseline;
  gap: .375rem;
  padding: 0;
  border: 0;
  background: transparent;
}
.vn-status-reading .vn-status-scene-icons {
  flex: none;
  width: 1em;
  min-width: 0;
  height: auto;
  font-size: 1em;
  line-height: 1;
}
.vn-status-reading .vn-status-gauge { width: min(100%, 7rem); margin-inline-start: auto; }
.vn-status-reading .vn-status-gauge-face { width: min(100%, 6rem); }
.vn-status-reading .vn-status-gauge-track { stroke: var(--status-rule); }
.vn-status-reading .vn-status-gauge-icon { font-size: 1rem; }
.vn-status-reading .vn-status-gauge-value { margin-top: .25rem; }
.vn-status-reading .status-standing-track { background: var(--status-rule); }
.vn-status-reading .vn-status-pips-meter { flex-wrap: wrap; }
.vn-status-scale { display: flex; gap: .1875rem; margin-top: .3125rem; }
.vn-status-scale i { height: .3125rem; border-radius: 2px; background: var(--status-rule); }
.vn-status-scale i[data-filled=true] { background: var(--field-color); }
.vn-status-items { display: flex; flex-wrap: wrap; gap: .375rem; }
.vn-status-item {
  min-width: 0;
  max-width: 100%;
  padding: .25rem .5rem;
  border: 1px solid var(--status-rule);
  border-radius: 999px;
  background: color-mix(in srgb, var(--status-accent) 8%, transparent);
  font-size: .8125rem;
}
.vn-status-item small { margin-inline-start: .5rem; color: var(--status-accent); }
.vn-status-field[data-format=inventory] .vn-status-items {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(8rem, 100%), 1fr));
}
.vn-status-field[data-format=inventory] .vn-status-slot {
  display: flex;
  align-items: baseline;
  gap: .375rem;
  border: 0;
  border-inline-start: 2px solid var(--field-color);
  border-radius: 0;
}
.vn-status-slot small { margin-inline-start: auto; font-variant-numeric: tabular-nums; }
.vn-status-empty { margin: 0; color: var(--status-muted); font-size: .875rem; }
.vn-status-fields > .vn-status-empty { grid-column: 1 / -1; padding: .625rem 0; }
.vn-status-footer { margin: .75rem 0 0; color: var(--status-muted); font-size: .8125rem; }

.classic-affinity { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, max-content); align-items: baseline; gap: .3125rem .5rem; color: var(--status-muted); font-size: .8125rem; }
.classic-affinity > span { text-align: start; }
.classic-affinity b { color: var(--status-ink); font-weight: 600; font-variant-numeric: tabular-nums; }
.classic-affinity-track { position: relative; grid-column: 1 / -1; margin: .1875rem .25rem; height: .3125rem; border-radius: 999px; background: var(--status-rule); }
.classic-affinity-track::before { content: ""; position: absolute; left: 50%; top: -3px; height: 11px; border-left: 1px solid var(--status-muted); }
.classic-affinity-track i { position: absolute; height: 100%; background: var(--field-color); }
.classic-affinity-track em { position: absolute; top: 50%; width: 8px; height: 8px; transform: translate(-50%, -50%); border-radius: 50%; background: var(--field-color); outline: 2px solid var(--color-card, #201d18); }

@container story-status (min-width: 26rem) {
  .vn-status-view[data-wrap-status-tabs] .vn-status-tabs { grid-template-columns: repeat(auto-fit, minmax(min(6rem, 100%), 1fr)); }
}
@container story-status (min-width: 36rem) {
  .vn-status-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 1.5rem; }
}
`;

export function StatusView({ config, variables, preview = false, classic = false, initialCategory = "overview" }) {
  const settings = normalizeStatusConfig(config);
  const [tab, setTab] = React.useState(initialCategory);
  const activeTab = settings.groups.some(group => group.id === tab) ? tab : settings.groups[0].id;
  const fields = settings.fields.filter(field => field.group === activeTab);
  return <div className="vn-status-view" data-status-classic={classic ? "" : undefined}
    data-wrap-status-tabs={classic || preview ? "" : undefined} style={{ "--status-accent": settings.accent }}>
    <style>{gaugeStyles + widgetStyles + statusStyles}</style>
    {settings.subtitle && <p className="vn-status-subtitle">{settings.subtitle}</p>}
    <div className="vn-status-tabs" role="tablist" aria-label="Status categories">
      {settings.groups.map((group, index) => <button key={group.id} type="button" id={`status-tab-${index}`} role="tab" aria-selected={activeTab === group.id} aria-controls="status-fields" tabIndex={activeTab === group.id ? 0 : -1} onClick={() => setTab(group.id)} onKeyDown={event => {
        const groups = settings.groups.map(group => group.id);
        const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (offset || event.key === "Home" || event.key === "End") {
          event.preventDefault();
          const next = event.key === "Home" ? groups[0] : event.key === "End" ? groups[groups.length - 1] : groups[(index + offset + groups.length) % groups.length];
          setTab(next); event.currentTarget.parentElement.querySelector(`#status-tab-${groups.indexOf(next)}`)?.focus();
        }
      }}>{group.label}</button>)}
    </div>
    <div className="vn-status-fields" id="status-fields" role="tabpanel" aria-labelledby={`status-tab-${settings.groups.findIndex(group => group.id === activeTab)}`}>
      {fields.map(field => {
        const range = field.format === "segments" ? statusRange(field, variables) : undefined;
        return <div key={field.id} className="vn-status-field" data-format={field.format} style={{ "--field-color": field.color }}>
          <div className="vn-status-label"><span aria-hidden="true">{field.icon}</span><span>{field.label}</span></div>
          <div className="vn-status-reading">
            {range && <span className="vn-status-ratio">{statusText(range.value)} / {range.max}</span>}
            <StatusWidget field={field} variables={variables} classic={classic} />
          </div>
        </div>;
      })}
      {!fields.length && <p className="vn-status-empty">No status fields in this category.</p>}
    </div>
    {!preview && <p className="vn-status-footer">Latest confirmed state</p>}
  </div>;
}
