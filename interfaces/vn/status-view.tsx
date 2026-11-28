import React from "react";
import { normalizeStatusConfig, statusRange, statusText } from "./status-data";
import { gaugeStyles } from "./status-gauge";
import { StatusWidget, widgetStyles } from "./status-widgets";

export const statusStyles = `
.vn-status-view{--status-accent:#c8b17e;color:#e8dfcd;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.5;min-width:0}
.vn-status-subtitle{margin:0 0 20px;color:var(--status-accent);font-size:14px}
.vn-status-tabs{display:flex;border-bottom:1px solid #b69a6940;gap:14px;margin-bottom:24px;overflow-x:auto;scrollbar-width:thin}
.vn-status-tabs button{min-height:44px;padding:8px 12px!important;background:transparent!important;cursor:pointer;border:0!important;border-bottom:2px solid transparent!important;font-size:16px!important;color:#bfb097!important;text-align:left}
.vn-status-tabs button[aria-selected=true]{border-bottom-color:var(--status-accent)!important;color:#e8dfcd!important}
.vn-status-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 18px}
.vn-status-field{grid-column:1/-1;min-width:0;overflow-wrap:anywhere}
.vn-status-field[data-format=segments]{grid-column:auto}
.vn-status-label{display:flex;align-items:center;gap:8px;font-size:16px;margin-bottom:7px}
.vn-status-label>span:first-child{color:var(--field-color)}
.vn-status-value{font-size:22px;color:#f0e5ce;overflow-wrap:anywhere;white-space:pre-wrap}
.vn-status-meter{height:27px;position:relative;overflow:hidden;border-radius:5px;background:#b69a6926}
.vn-status-fill{height:100%;background:var(--field-color);border-radius:5px}
.vn-status-meter>span{position:absolute;inset:0;display:grid;place-items:center;font-size:14px;color:#fff;text-shadow:0 1px 3px #000}
.vn-status-scale{display:flex;gap:4px;margin-top:8px}
.vn-status-scale i{height:5px;border-radius:2px;background:#b69a6940;flex:1}
.vn-status-scale i[data-filled=true]{background:var(--field-color)}
.vn-status-ratio{margin-left:auto;font-size:12px;color:#bfb097}
.vn-status-items{display:flex;flex-wrap:wrap;gap:8px}
.vn-status-item{border:1px solid #b69a694d;background:#b69a6912;border-radius:24px;padding:6px 12px;font-size:14px}
.vn-status-item small{margin-left:10px;color:var(--status-accent)}
.vn-status-field[data-format=inventory] .vn-status-items{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.vn-status-field[data-format=inventory] .vn-status-item{border-radius:5px;padding:14px 10px;min-width:0}
.vn-status-empty{color:#bfb097;font-size:14px;margin:0}
.vn-status-footer{border-top:1px solid #b69a6933;margin-top:24px;padding-top:14px;color:#bfb097;font-size:12px}
.classic-affinity{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:8px;color:#c4b8a5;font-size:13px}
.classic-affinity b{font-variant-numeric:tabular-nums;color:#f0e5d4}
.classic-affinity-track{position:relative;grid-column:1/-1;margin:4px 5px 3px;height:5px;border-radius:3px;background:#4b4336}
.classic-affinity-track:before{content:"";position:absolute;left:50%;top:-3px;height:11px;border-left:1px solid #b8aa8c}
.classic-affinity-track i{position:absolute;height:100%;background:var(--field-color)}
.classic-affinity-track em{position:absolute;width:8px;height:8px;top:50%;transform:translate(-50%,-50%);border-radius:50%;background:var(--field-color);outline:2px solid #201d18}

.vn-status-fields{gap:12px;align-items:start}
.vn-status-field{border-top:1px solid #40382c;padding-top:12px}
.vn-status-field:is([data-format=value],[data-format=bar],[data-format=resource],[data-format=scene],[data-format=gauge],[data-format=xp-ring],[data-format=affinity]){grid-column:auto}
.vn-status-field .vn-status-label{font-weight:600;color:#c4b8a5}
.vn-status-field .vn-status-meter{height:42px;background:transparent;border-radius:0;display:flex;align-items:flex-end;padding-bottom:1px}
.vn-status-meter::before{content:"";position:absolute;inset:auto 0 1px;height:5px;background:#40382c;border-radius:3px}
.vn-status-meter .vn-status-fill,.vn-status-meter .vn-status-trail{height:5px;border-radius:3px}
.vn-status-meter .vn-status-trail{top:auto;bottom:1px}
.vn-status-meter>span{display:block;text-align:start;font-size:21px;line-height:1.3;font-variant-numeric:tabular-nums;color:#f0e5d4;text-shadow:none}
.vn-status-field[data-format=inventory] .vn-status-items{grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:4px}
.vn-status-field[data-format=inventory] .vn-status-slot{display:flex;align-items:baseline;border:0;border-left:2px solid var(--field-color);border-radius:0;padding:8px 10px}
.vn-status-slot small{margin-left:auto;padding-left:6px;font-variant-numeric:tabular-nums}
.vn-status-scene{border:0;border-left:2px solid var(--field-color);border-radius:0;background:transparent;padding:4px 8px;font-size:18px}
@media(max-width:360px){.vn-status-tabs{gap:8px}.vn-status-tabs button{font-size:14px!important}.vn-status-field[data-format=inventory] .vn-status-items{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

export function StatusView({ config, variables, preview = false, classic = false, initialCategory = "overview" }) {
  const settings = normalizeStatusConfig(config);
  const [tab, setTab] = React.useState(initialCategory);
  const activeTab = settings.groups.some(group => group.id === tab) ? tab : settings.groups[0].id;
  const fields = settings.fields.filter(field => field.group === activeTab);
  return <div className="vn-status-view" style={{ "--status-accent": settings.accent, containerType: "inline-size" }}>
    <style>{statusStyles + gaugeStyles + widgetStyles}</style>
    <p className="vn-status-subtitle">{settings.subtitle}</p>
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
        const range = statusRange(field, variables);
        return <div key={field.id} className="vn-status-field" data-format={field.format} style={{ "--field-color": field.color }}>
          <div className="vn-status-label"><span aria-hidden="true">{field.icon}</span><span>{field.label}</span>{field.format === "segments" && <span className="vn-status-ratio">{statusText(range.value)} / {range.max}</span>}</div>
          <StatusWidget field={field} variables={variables} classic={classic} />
        </div>;
      })}
      {!fields.length && <p className="vn-status-empty">No status fields in this category.</p>}
    </div>
    {!preview && <p className="vn-status-footer">Latest confirmed state</p>}
  </div>;
}
