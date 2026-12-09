#!/usr/bin/env node
// Negative proof that `scripts/gate-public-tree.mjs` fires on each thing it exists to keep out
// of the public tree, in the file types where those things actually turn up, and stays quiet on
// the two strings it deliberately allows.
//
// Each probe is a throwaway git repository holding one committed file. The gate is pointed at it
// through GATE_PUBLIC_TREE_ROOT. A failing probe must name its own file and rule, so a gate
// that fails for an unrelated reason (a crash, a bad fixture) does not count as proof.
//
// The forbidden strings are assembled from parts, so this file never contains one whole and the
// gate does not flag its own proof.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'gate-public-tree.mjs');
const EXPECTED_PROBE_COUNT = 15;

const NOTES = '.plan' + 'ning/' + 'STATE' + '.md';
const LOCAL = '/Us' + 'ers/dan/x';
const ALLOWED_LOCAL = '/Us' + 'ers/someone/records.js';
const MAIL = 'someone' + '@' + 'gmail.com';
const ALLOWED_MAIL = 'noreply' + '@' + 'anthropic.com';
const OLC = 'ol' + 'c-matching';
const NOTE_DOC = '05.3-' + 'RESEARCH.md';
const PLAN_ID = 'Plan ' + '02-1' + '2';
const PUBLISHED_CONTRACT = '04-UI-' + 'SPEC.md';

const PROBES = [
  { file: 'a.js', text: `// see ${NOTES}\n`, expect: 'a.js:1: notes-path' },
  { file: 'b.php', text: `<?php\n$p = '${LOCAL}';\n`, expect: 'b.php:2: local-path' },
  {
    file: 'pnpm-lock.yaml',
    text: `lockfileVersion: '9.0'\n  resolution: {directory: ${LOCAL}}\n`,
    expect: 'pnpm-lock.yaml:2: local-path',
  },
  { file: 'c.md', text: `mail ${MAIL}\n`, expect: 'c.md:1: email' },
  { file: 'g.js', text: `// see ${NOTE_DOC}\n`, expect: 'g.js:1: notes-doc' },
  { file: 'h.js', text: `// ${PLAN_ID} found it\n`, expect: 'h.js:1: notes-doc' },
  { file: 'j.js', text: `// ${PLAN_ID.toUpperCase()} measured it\n`, expect: 'j.js:1: notes-doc' },
  { file: 'k.md', text: '// as plan `' + '05.3-1' + '0` found\n', expect: 'k.md:1: notes-doc' },
  {
    file: 'l.js',
    text: '// 05.4-' + '03 measured 9 kB on 2026-08-15, version 1.2.3-04\n',
    expect: 'l.js:1: notes-doc',
  },
  { file: 'i.js', text: `// transcribed from ${PUBLISHED_CONTRACT}\n`, expect: null },
  { file: '.gitignore', text: `/${NOTES.split('/')[0]}\n`, expect: null },
  { file: 'f.md', text: `uses vite@8.2.1 and lit@3.3.3\n`, expect: null },
  { file: 'composer.lock', text: `{"email": "${MAIL}"}\n`, expect: null },
  { file: 'd.json', text: `{\n  "name": "${OLC}"\n}\n`, expect: 'd.json:2: old-prefix' },
  { file: 'e.js', text: `// ${ALLOWED_LOCAL}\n// ${ALLOWED_MAIL}\n`, expect: null },
];

if (PROBES.length !== EXPECTED_PROBE_COUNT) {
  console.error(
    `gate:public-tree-selftest FAILED — ${PROBES.length} probes declared, expected ${EXPECTED_PROBE_COUNT}.`,
  );
  process.exit(1);
}

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
}

const problems = [];
let ran = 0;
for (const probe of PROBES) {
  const scratch = mkdtempSync(join(tmpdir(), 'webnubs-public-tree-selftest-'));
  try {
    git(scratch, 'init', '-q');
    writeFileSync(join(scratch, probe.file), probe.text);
    git(scratch, 'add', probe.file);
    const result = spawnSync(process.execPath, [GATE], {
      encoding: 'utf8',
      env: { ...process.env, GATE_PUBLIC_TREE_ROOT: scratch },
    });
    ran += 1;
    const output = `${result.stdout}${result.stderr}`;
    if (probe.expect === null) {
      if (result.status !== 0)
        problems.push(`${probe.file}: the gate refused an allowed string\n${output}`);
    } else if (result.status === 0) {
      problems.push(`${probe.file}: the gate passed\n${output}`);
    } else if (!output.includes(probe.expect)) {
      problems.push(`${probe.file}: the gate failed without saying "${probe.expect}"\n${output}`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (ran !== EXPECTED_PROBE_COUNT)
  problems.push(`${ran} probes ran, expected ${EXPECTED_PROBE_COUNT}`);
if (problems.length > 0) {
  console.error(`gate:public-tree-selftest FAILED\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`gate:public-tree-selftest PASSED — ${ran} probes, each for its own reason.`);
