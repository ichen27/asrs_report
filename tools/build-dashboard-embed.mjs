import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const entryFile = path.join(rootDir, 'src/public/dashboard/app.js');
const styleFile = path.join(rootDir, 'src/public/dashboard/styles.css');
const outFile = path.join(rootDir, 'src/public/dashboard-embed.html');

const importPattern = /^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"];\s*$/gm;

function resolveImport(specifier, importer) {
  if (!specifier.startsWith('.')) {
    throw new Error(`Dashboard embed can only bundle local imports: ${specifier}`);
  }

  const base = path.resolve(path.dirname(importer), specifier);
  return path.extname(base) ? base : `${base}.js`;
}

function stripModuleSyntax(source) {
  return source
    .replace(importPattern, '')
    .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
}

async function collectModules(filePath, seen = new Set(), ordered = []) {
  const normalized = path.normalize(filePath);
  if (seen.has(normalized)) {
    return ordered;
  }
  seen.add(normalized);

  const source = await readFile(normalized, 'utf8');
  const imports = [...source.matchAll(importPattern)]
    .map((match) => resolveImport(match[1], normalized));

  for (const importedFile of imports) {
    await collectModules(importedFile, seen, ordered);
  }

  ordered.push({
    filePath: normalized,
    source: stripModuleSyntax(source).trim(),
  });
  return ordered;
}

function escapeScript(source) {
  return source.replaceAll('</script', '<\\/script');
}

function escapeStyle(source) {
  return source.replaceAll('</style', '<\\/style');
}

async function main() {
  const [css, modules] = await Promise.all([
    readFile(styleFile, 'utf8'),
    collectModules(entryFile),
  ]);
  const script = modules
    .map((module) => {
      const relativePath = path.relative(rootDir, module.filePath);
      return `/* ${relativePath} */\n${module.source}`;
    })
    .join('\n\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
${escapeStyle(css).trim()}
  </style>
</head>
<body>
  <div id="app" class="app" aria-live="polite"></div>
  <script type="module">
${escapeScript(script)}
  </script>
</body>
</html>
`;

  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, html, 'utf8');
  process.stdout.write(`Wrote ${path.relative(rootDir, outFile)} from ${modules.length} modules\n`);
}

main().catch((error) => {
  console.error(`Failed to build dashboard embed: ${error.stack || error.message}`);
  console.error(`Entry: ${pathToFileURL(entryFile).href}`);
  process.exitCode = 1;
});
