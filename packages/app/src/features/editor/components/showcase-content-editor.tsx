import { useMemo, useState } from "react";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { Code2, FilePenLine, Palette } from "lucide-react";
import { RichTextEditor } from "@/components/arc/rich-text-editor/rich-text-editor";
import { CARD_SHOWCASE_CSS_LIMIT, CARD_SHOWCASE_HTML_LIMIT, type CardShowcase } from "@yumina/engine";
import { DebouncedTextarea } from "./debounced-field";

type Node = DefaultTreeAdapterMap["childNode"];
const richTags = new Set("p h1 h2 h3 ul ol li blockquote pre hr strong b em i s br code a".split(" "));
function isRich(node: Node): boolean {
  if (node.nodeName === "#text") return true;
  return "tagName" in node && richTags.has(node.tagName) &&
    node.attrs.every(a => node.tagName === "a" && a.name === "href" && /^(https?:|mailto:|tel:|\/|#)/i.test(a.value)) &&
    node.childNodes.every(isRich);
}

function editableRegions(html: string) {
  const root = parseFragment(html, { sourceCodeLocationInfo: true });
  const regions: { start: number; end: number; label: string }[] = [];
  if (root.childNodes.every(isRich)) return [{ start: 0, end: html.length, label: "Card content" }];
  function visit(node: Node) {
    if (!("tagName" in node) || !["article","section","div","main","header","footer","aside"].includes(node.tagName)) return;
    const loc = node.sourceCodeLocation;
    if (loc?.startTag && loc.endTag && node.childNodes.every(isRich)) {
      regions.push({ start: loc.startTag.endOffset, end: loc.endTag.startOffset,
        label: node.attrs.find(a => a.name === "class")?.value || node.tagName });
    } else node.childNodes.forEach(visit);
  }
  root.childNodes.forEach(visit);
  regions.push({ start: html.length, end: html.length, label: "New text section" });
  return regions;
}

export function ShowcaseContentEditor({ config, commit, readOnly }: {
  config: CardShowcase; commit: (field: keyof CardShowcase, value: string) => void; readOnly: boolean;
}) {
  const [mode, setMode] = useState<"visual" | "html" | "css">("visual");
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const regions = useMemo(() => editableRegions(config.html), [config.html]);
  const region = regions[Math.min(index, regions.length - 1)]!;
  const source = mode === "css" ? "css" : "html";
  return <section aria-label="Showcase editor" className="showcase-content-editor flex min-w-0 flex-col self-start rounded-xl border border-border bg-card">
    <div className="flex flex-wrap gap-1 border-b border-border p-2">
      {([["visual","Write",FilePenLine],["html","HTML",Code2],["css","CSS",Palette]] as const).map(([key,label,Icon]) =>
        <button key={key} type="button" aria-pressed={mode===key} onClick={() => {setMode(key);setError("");}}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground">
          <Icon size={16}/>{label}
        </button>)}
    </div>
    {mode === "visual" ? <div className="showcase-writing space-y-3 p-4">
      {(regions.length > 1 || region.label === "New text section") && <label className="block text-xs text-muted-foreground">Text section
        <select className="mt-1 block w-full rounded-lg border border-border bg-background p-2" value={Math.min(index, regions.length-1)} onChange={e=>setIndex(Number(e.target.value))}>
          {regions.map((r,i)=><option key={i} value={i}>{r.label}</option>)}
        </select></label>}
      <RichTextEditor className="showcase-rich-surface" key={index} editsOnly readOnly={readOnly} aria-label="Showcase rich text" placeholder="Write your card introduction, or type / for blocks…"
        value={config.html.slice(region.start, region.end)} onChange={doc => {
          if (readOnly) return;
          const body = doc.empty ? "" : doc.html;
          const addition = region.label === "New text section" && body;
          const next = config.html.slice(0,region.start) + (addition ? '<section class="showcase-text">'+body+'</section>' : body) + config.html.slice(region.end);
          if (next.length > CARD_SHOWCASE_HTML_LIMIT) {setError("Card content exceeds the HTML limit.");return;}
          setError("");commit("html", next);
        }}/>
    </div> : <DebouncedTextarea key={source} readOnly={readOnly} aria-label={'Card showcase '+source.toUpperCase()} spellCheck={false}
      maxLength={source==="html"?CARD_SHOWCASE_HTML_LIMIT:CARD_SHOWCASE_CSS_LIMIT} value={config[source]} onCommit={value=>commit(source,value)}
      className="block min-h-72 w-full resize-y rounded-b-xl bg-background p-4 font-mono text-sm" />}
    {error && <p role="alert" className="px-4 pb-3 text-sm text-destructive">{error}</p>}
  </section>;
}
