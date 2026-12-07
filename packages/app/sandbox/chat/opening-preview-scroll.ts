/** The preview can host the built-in chat, VN, or a creator's own scroll pane. */
export function findOpeningPreviewScrollport(host: HTMLElement, userScrolled: WeakSet<Element>): Element | null {
  const view = host.ownerDocument.defaultView;
  if (!view) return null;
  const bounds = host.getBoundingClientRect();
  const visibleScrollArea = (element: Element) => {
    if (element.clientHeight === 0 || element.scrollHeight <= element.clientHeight + 1
      || element.closest("[hidden],[inert],[aria-hidden='true'],[role='dialog'],[role='menu'],textarea,select,[contenteditable='true']")) return 0;
    const style = view.getComputedStyle(element);
    if (!["auto", "scroll", "overlay"].includes(style.overflowY) || style.visibility !== "visible") return 0;
    const rect = element.getBoundingClientRect();
    const width = Math.max(0, Math.min(rect.right, bounds.right, view.innerWidth) - Math.max(rect.left, bounds.left, 0));
    const height = Math.max(0, Math.min(rect.bottom, bounds.bottom, view.innerHeight) - Math.max(rect.top, bounds.top, 0));
    return width * height;
  };
  const nearbyScrollport = (element: Element): Element | null => {
    for (let ancestor: Element | null = element; ancestor && ancestor !== host; ancestor = ancestor.parentElement) {
      if (visibleScrollArea(ancestor) > 0) return ancestor;
    }
    return visibleScrollArea(host) > 0 ? host : null;
  };

  for (const list of host.querySelectorAll(".play-message-scroll")) {
    const viewport = nearbyScrollport(list);
    if (viewport) return viewport;
  }
  const passage = host.querySelector(".vn-dialogue .vn-text");
  if (passage) return nearbyScrollport(passage);
  for (const message of host.querySelectorAll("[role='log'], [data-message-id]")) {
    const viewport = nearbyScrollport(message);
    if (viewport) return viewport;
  }

  // Unmarked custom interfaces have no transcript selector. Prefer a pane the
  // reader moved and otherwise use the largest visible vertical scroll area.
  const candidates = [host, ...host.querySelectorAll("*")]
    .map(element => ({ element, area: visibleScrollArea(element) }))
    .filter(candidate => candidate.area > 0)
    .sort((a, b) => Number(userScrolled.has(b.element)) - Number(userScrolled.has(a.element)) || b.area - a.area);
  return candidates[0]?.element ?? null;
}
