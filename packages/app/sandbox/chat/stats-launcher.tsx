import { CardFormatTitle } from "../../src/components/card-format-title";
import { ModalHeader, ModalSurface } from "../../src/components/ui/modal-surface";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useYumina, type SandboxedYuminaAPI } from "../sandbox-context";
import { SandboxPlatformOverlay } from "../platform-overlay-portal";
import { StatusView } from "./vn-status-view.js";
import shield from "./stat-shield.svg?raw";
import "./stats-launcher.css";

function Crest() {
  return <span className="story-stat-crest" aria-hidden="true" dangerouslySetInnerHTML={{ __html: shield }} />;
}

export function StatsLauncher() {
  const api = useYumina();
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState<Awaited<ReturnType<SandboxedYuminaAPI["getStoryStatus"]>>>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const read = useRef(api.getStoryStatus);
  read.current = api.getStoryStatus;
  const activeTurns = api.messages.map(message => `${message.id}:${message.activeSwipeIndex ?? 0}:${message.status ?? ""}`).join("|");
  useEffect(() => {
    if (!open) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    let active = true;
    setFailed(false);
    setStats(null);
    read.current().then(rows => {
      if (active) setStats(rows);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [open, retry, api.sessionId, activeTurns, api.isStreaming, api.variables]);
  return <>
    <button ref={trigger} type="button" className="story-stat-trigger" aria-label="Story stats" title="Story stats" onClick={() => setOpen(true)}><i aria-hidden="true" className="story-tool-icon icon-stats" /><span>Stats</span></button>
    {open && <SandboxPlatformOverlay><ModalSurface asChild><dialog ref={dialog} data-modal-tool="" className="story-stat-dialog" aria-labelledby="story-stat-title"
      onClose={() => { setOpen(false); trigger.current?.focus(); }} onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <section><ModalHeader asChild><header data-vn-dialog-header=""><Crest /><div><h2 data-vn-dialog-title="" id="story-stat-title">{stats?.config?.title || "Story stats"}</h2><small><CardFormatTitle name={api.worldName} /></small></div>
        <button type="button" data-vn-dialog-close="" aria-label="Close stats" onClick={() => dialog.current?.close()}><X size={18} /></button></header></ModalHeader>
        {failed ? <p role="alert">Stats couldn’t load. <button onClick={() => setRetry(n => n + 1)}>Try again</button></p> :
          stats === null ? <p role="status">Loading stats…</p> : !stats.config?.fields.length ? <p>This story has no active stats yet.</p> :
          <div className="story-stat-visuals"><StatusView classic config={stats.config} variables={stats.values} /></div>}
      </section></dialog></ModalSurface></SandboxPlatformOverlay>}
  </>;
}
