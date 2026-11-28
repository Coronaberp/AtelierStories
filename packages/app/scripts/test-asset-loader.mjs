export async function load(url, context, nextLoad) {
  if (url.startsWith("file:") && /\.(?:css|png|webp|svg)$/.test(url)) {
    return { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(url)};` };
  }
  return nextLoad(url, context);
}
