// "Build": the widget is plain ES2022 with no imports, so a build is a copy into
// a pinned, versioned directory. Two pinned builds are produced so the suite can
// check that two versions coexist on one page.
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
rmSync(join(root, 'dist'), { recursive: true, force: true });
for (const version of ['1.0.0', '1.0.1']) {
  const out = join(root, 'dist', version);
  mkdirSync(out, { recursive: true });
  for (const file of ['two-bucket-sort.js', 'register.js']) {
    const source = readFileSync(join(root, 'src', file), 'utf8');
    writeFileSync(join(out, file), `// acme-two-bucket-sort build ${version}\n${source.replaceAll('__BUILD__', version)}`);
  }
  // Editor artefacts (FORM-001, FORM-028): copied verbatim, never JS exports (FORM-003).
  for (const file of ['form-schema.json', 'custom-elements.json', 'catalogs/en.json']) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), readFileSync(join(root, 'src', file)));
  }
}
console.log('built dist/1.0.0 and dist/1.0.1');
