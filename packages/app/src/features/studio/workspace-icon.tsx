import type { ReactNode } from "react";

const drawings = {
  narratives: (
    <>
      <path d="M5.5 17.5 8 10c3.9-4.6 8.1-7.4 12-7-1 4.6-4.5 9.1-9.1 12l-5.4 2.5Z" />
      <path d="m4 20 11.5-12.5M11.5 10.5l.4-3.4M13 11.8l3.4-.4M10 20.5h10" />
    </>
  ),
  lorebook: (
    <>
      <path d="M5 3.5h13a1.5 1.5 0 0 1 1.5 1.5v12.5H6a2 2 0 0 0 0 4h13.5M4 19.5v-14a2 2 0 0 1 2-2M7.5 4v13" />
      <path d="m13.5 6.8 2.8 3.7-2.8 3.7-2.8-3.7 2.8-3.7Z" />
    </>
  ),
  mechanics: (
    <>
      <path d="m10.1 3-.7 2.1-2 .9-2.1-.8-1.9 3.2L5 10v2.2l-1.6 1.6 1.9 3.2 2.1-.8 2 .9.7 2.1h3.8l.7-2.1 2-.9 2.1.8 1.9-3.2-1.6-1.6V10l1.6-1.6-1.9-3.2-2.1.8-2-.9-.7-2.1h-3.8Z" transform="translate(0 1)" />
      <path d="m12 8.3 3.7 3.7-3.7 3.7L8.3 12 12 8.3Z" />
    </>
  ),
  presentation: (
    <>
      <path d="M2.5 4.5h19M4 5v13.5c1.1-1.6 2.2-2.3 4-2.5l-1.2-4.2C10 10 11.3 7.9 12 5c.7 2.9 2 5 5.2 6.8L16 16c1.8.2 2.9.9 4 2.5V5M3 20h18" />
      <path d="m4.7 12.7 2.1-.9m12.5.9-2.1-.9" />
    </>
  ),
  "card-details": (
    <>
      <path d="M3 5h14l4 4v10H3V5Zm13.5.5V10H21" />
      <circle cx="8" cy="10.2" r="1.6" />
      <path d="M5.5 15.8c.5-3 4.5-3 5 0M13 13h5M13 16h3.4" />
    </>
  ),
  panels: (
    <>
      <path d="M11 19H3.5V4.5h16V10M4 9h15M8.5 9v9.5" />
      <path d="M17.5 12.5v8m-4-4h8" />
    </>
  ),
  playtest: <path d="M3.5 4.5h17V19h-17V4.5Zm2 3h13m-9 2.6 5 3-5 3v-6Z" />,
  marketplace: <path d="m3 9 2-5h14l2 5c0 2.5-3 3.3-4.5 1.5-1.2 2-3.3 2-4.5 0-1.2 2-3.3 2-4.5 0C6 12.3 3 11.5 3 9Zm2 3v8h14v-8m-9 8v-5h4v5" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
} satisfies Record<string, ReactNode>;

export type WorkspacePanel = Exclude<keyof typeof drawings, "panels" | "close">;

export function WorkspaceIcon({ name, size = 20 }: { name: keyof typeof drawings; size?: number }) {
  return (
    <svg data-workspace-icon={name} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">
      {drawings[name]}
    </svg>
  );
}
