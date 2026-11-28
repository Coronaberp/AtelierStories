/** Repair the known authored relationship meter without changing its surrounding layout. */
export function repairRelationshipLayout(source) {
  if (!source.includes("function RelationshipPips(") || !source.includes('className="vn-rel-side vn-rel-neg"')) return source;
  const meter = [
    'function RelationshipPips({ field, variables }) {',
    '  const range = statusRange(field, variables);',
    '  const numeric = range.value;',
    '  const pips = statusPips(range, field.pipCount || 10);',
    '  const tone = numeric === null ? "—" : numeric === 0 ? "Neutral" : pips.negative ? "Hostile" : "Close";',
    '  const sign = numeric === null || numeric <= 0 ? "" : "+";',
    '  return <div className="vn-rel-pips" aria-label={`${field.label}: ${statusText(numeric)} / ${range.max}`}>',
    '    <div className="vn-rel-side vn-rel-meter">{Array.from({ length: pips.count }, (_, i) => <i key={i} className={i < pips.filled ? pips.negative ? "vn-rel-filled vn-rel-black" : "vn-rel-filled" : ""} />)}</div>',
    '    <span className="vn-rel-tone">{tone} <b>{sign}{numeric === null ? "—" : numeric}</b></span>',
    '  </div>;',
    '}',
  ].join('\n');
  if (!source.includes('statusPips }')) source = source.replace('statusText, statusValue }', 'statusText, statusValue, statusPips }');
  return source.replace(/function RelationshipPips\([\s\S]*?\n}\n\nfunction renderField/, meter + '\n\nfunction renderField')
    .replace('.vn-rel-center{', '.vn-rel-meter{max-width:100%;flex:1 1 100%}\n.vn-rel-center{')
    .replace('field.format === "pips" && field.variableId.indexOf("rel-") === 0', 'field.format === "pips" && range.min < 0 && range.max > 0');
}
