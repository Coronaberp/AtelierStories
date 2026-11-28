/** Upgrade only the recognizable shipped VN choice handler; authored variants stay untouched. */
export function upgradeVnAutoChoicesFiles(files: Record<string, string>, currentSource: string): Record<string, string> {
  let updated = files;
  const start = currentSource.indexOf("  async function generateChoices() {");
  const end = currentSource.indexOf("  function choose(choice, approved = false) {", start);
  if (start < 0 || end < 0) return files;
  const handler = currentSource.slice(start, end);
  for (const [name, source] of Object.entries(files)) {
    if (!name.endsWith(".tsx") || !source.includes('className="vn-stage"') || source.includes("autoChoiceAttempt") || !source.includes("const choiceTarget = React.useRef(latestTurn);") || !source.includes("const storyActive =") || !source.includes('className="vn-custom-choice"') && !source.includes("vn-choice vn-custom-choice")) continue;
    const oldStart = source.indexOf("  async function generateChoices() {");
    const oldEnd = source.indexOf("  function choose(choice, approved = false) {", oldStart);
    if (oldStart < 0 || oldEnd < 0 || !source.slice(oldStart, oldEnd).includes("!choiceReady") || !source.includes("|| choiceRequest.current || !personaControl.ready")) continue;
    let next = source.slice(0, oldStart) + handler + source.slice(oldEnd);
    next = next.replace("  const choiceRequest = React.useRef(false);", '  const choiceRequest = React.useRef(false);\n  const autoChoiceAttempt = React.useRef("");');
    next = next.replace("  const choiceTarget = React.useRef(latestTurn);\n  choiceTarget.current = latestTurn;", '  const choiceTarget = React.useRef("");');
    next = next.replace('  const lastMessage = (api.messages || []).at(-1);', '  const lastMessage = (api.messages || []).at(-1);\n  choiceTarget.current = `${latestTurn}:${lastMessage?.id || ""}`;');
    next = next.replace("|| choiceRequest.current || !personaControl.ready", "|| !personaControl.ready");
    next = next.replace('disabled={api.readOnly || generatingChoices || !personaControl.ready || personaControl.saving} onClick={() => setPanel("composer")}', 'disabled={api.readOnly || !personaControl.ready || personaControl.saving} onClick={() => setPanel("composer")}');
    if (updated === files) updated = { ...files };
    updated[name] = next;
  }
  return updated;
}
