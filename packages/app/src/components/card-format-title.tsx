/** Card format prefixes belong to the saved name; translate them only for display. */
export function CardFormatTitle({ name }: { name: string }) {
  const match = /^\s*\[(chat|vn)\]\s*/i.exec(name);
  if (!match) return <>{name}</>;
  const chat = match[1]!.toLowerCase() === "chat";
  const label = chat ? "Chat" : "Visual novel";
  return <>
    <svg role="img" aria-label={label} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      style={{ display: "inline-block", width: "1em", height: "1em", marginInlineEnd: ".38em", verticalAlign: "-.12em", color: "var(--color-primary, #d4c292)" }}>
      <title>{label}</title>
      {chat ? <><path d="M4 3.5h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z" /><path d="M20 8v8a2 2 0 0 1-2 2h-2v3l-4-3" /></>
        : <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M3 15h18M6 17.5h7M5 14l4-5 4 5" /><circle cx="16.5" cy="8.5" r="1.3" fill="currentColor" stroke="none" /></>}
    </svg>{name.slice(match[0].length)}
  </>;
}
