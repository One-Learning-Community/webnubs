#!/usr/bin/env node
// Refuse anything in the tracked tree that must not be public.
//
// This repository is public; its planning notes live in a separate private repository that is
// checked out beside the code and ignored by it. Four kinds of string would leak the private side
// or a machine's details, and none of them belongs in a published file:
//
//   notes-path  a path into the private notes. Nobody outside can follow it, so a comment that
//               cites one points at nothing. State the fact instead.
//   local-path  an absolute macOS home path. It names a person's machine and means nothing on
//               anyone else's. The made-up home folders tests use as placeholders are allowed.
//   email       an email address, other than the project's own and the reserved example domains.
//               Lockfiles are exempt from this rule: the addresses in them are third-party
//               package authors', published with those packages.
//   notes-doc   a private notes document named without its path: a phase's context, research,
//               plan, summary, review, verification, validation or patterns file, the notes'
//               state, roadmap and requirements files, or a plan by its number (`NN.N-NN`, `NN-NN`). The five UI
//               design contracts (`<phase>-UI-SPEC.md`) are not notes: they are published under
//               docs/design/ with the same names, so a mention of one resolves.
//   old-prefix  the vendor prefix the published widgets used to carry before they took the
//               project's own name (`webnubs-`).
//
// Every tracked file is scanned, staged ones included. A file with a NUL byte in its first 8 KB is
// treated as binary and skipped, and the summary says how many were.
//
// The patterns are assembled from parts so this file does not match itself.
//
// GATE_PUBLIC_TREE_ROOT points the gate at another git repository; its selftest uses that.
//
// Exit codes: 0 clean, 1 one or more hits, 2 the tree could not be listed.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT =
  process.env.GATE_PUBLIC_TREE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const NOTES_PATHS = ['.plan' + 'ning/', 'docs/super' + 'powers', '.claude/CLAUDE' + '.md'];
const PLACEHOLDER_HOMES = /^\/Users\/(someone|alice|bob|x)\//;
const LOCKFILES = new Set(['pnpm-lock.yaml', 'composer.lock', 'package-lock.json']);
const ALLOWED_EMAILS = new Set(['noreply@anthropic.com', 'dan@onelearningcommunity.com']);
// The reserved example domains (RFC 2606) and GitHub's no-reply domain.
const ALLOWED_EMAIL_DOMAINS =
  /(^|\.)(example\.(com|org|net)|example|invalid|test|users\.noreply\.github\.com)$/i;

const NOTE_KINDS = ['CONTEXT', 'RESEARCH', 'PLAN', 'SUMMARY', 'REVIEW', 'VERIFICATION'];
const NOTE_DOC = new RegExp(
  [
    `\\b\\d{2}(\\.\\d+)?(-\\d{2})?-(${[...NOTE_KINDS, 'VALIDATION', 'PATTERNS', 'DISCUSSION-LOG'].join('|')})\\b`,
    `\\b(STATE|ROADMAP|REQUIREMENTS)\\.md\\b`,
    // A plan's number, bare or not: `NN.N-NN` or `NN-NN`, the first N a zero. The look-behind keeps the month-day of a
    // date (`2026-08-15`) from matching.
    `(?<!\\d-)\\b0\\d(\\.\\d+)?-\\d{2}\\b`,
  ].join('|'),
  'g',
);

const RULES = [
  {
    name: 'notes-path',
    pattern: new RegExp(NOTES_PATHS.map(escape).join('|'), 'g'),
    allowed: () => false,
    // `.gitignore` has to name the notes paths: it is what keeps them out of this repository.
    skip: (file) => file === '.gitignore',
  },
  {
    name: 'local-path',
    pattern: new RegExp('/Us' + 'ers/[A-Za-z][^\\s\'"`)]*', 'g'),
    allowed: (match) => PLACEHOLDER_HOMES.test(match),
  },
  {
    name: 'email',
    // The last label must be letters, so `vite@8.2.1` in a lockfile or a comment is not an address.
    pattern: /\b[\w.+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g,
    skip: (file) => LOCKFILES.has(file.split('/').pop()),
    allowed: (match) => {
      const address = match.toLowerCase();
      return ALLOWED_EMAILS.has(address) || ALLOWED_EMAIL_DOMAINS.test(address.split('@')[1]);
    },
  },
  {
    name: 'notes-doc',
    pattern: NOTE_DOC,
    allowed: () => false,
    // Each entry's `since` names the plan that introduced it. That is working data for
    // gate:test-selectors, which reads the plan's state from the notes when they are present.
    skip: (file) => file === 'test-selectors.json',
  },
  {
    name: 'old-prefix',
    pattern: new RegExp('\\bol' + 'c-[a-z]', 'gi'),
    allowed: () => false,
  },
];

const listed = spawnSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' });
if (listed.status !== 0) {
  console.error(`gate:public-tree — could not list the tracked files in ${ROOT}\n${listed.stderr}`);
  process.exit(2);
}
const files = listed.stdout.split('\0').filter(Boolean);

const hits = [];
let scanned = 0;
let binary = 0;
for (const file of files) {
  let bytes;
  try {
    bytes = readFileSync(join(ROOT, file));
  } catch {
    continue; // listed but deleted in the working tree, or a dangling symlink: nothing to publish
  }
  if (bytes.subarray(0, 8192).includes(0)) {
    binary += 1;
    continue;
  }
  scanned += 1;
  const lines = bytes.toString('utf8').split('\n');
  lines.forEach((line, index) => {
    for (const rule of RULES) {
      if (rule.skip?.(file)) continue;
      for (const match of line.matchAll(rule.pattern)) {
        if (!rule.allowed(match[0])) hits.push(`${file}:${index + 1}: ${rule.name} (${match[0]})`);
      }
    }
  });
}

const summary = `${scanned} text files scanned, ${binary} binary skipped`;
if (hits.length > 0) {
  console.error(`gate:public-tree FAILED — ${hits.length} hits; ${summary}\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`gate:public-tree PASSED — ${summary}.`);
