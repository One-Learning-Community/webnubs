#!/usr/bin/env node
// The requirement-identifier stability gate.
//
// An identifier is the permanent join key between the specification prose,
// requirements.json, every conformance assertion, and every third-party
// implementation report. If somebody deletes an obsolete requirement and the
// next addition in that section reuses its number, every one of those
// references silently changes meaning. Nothing else in the toolchain notices,
// because both states are internally consistent.
//
// This gate is the thing that notices. It diffs the requirements generated from
// the current working tree against the copy committed at the most recent
// release tag.
//
//   removed identifier   -> error, unless recorded in spec/deprecated.json
//   changed text         -> review flag, printed, exit code unaffected
//   added identifier     -> fine, that is how the specification grows
//
// Before the first release tag there is no baseline. That state is a SKIP, and
// it prints loudly enough that nobody reads it as a green check. A gate that
// silently succeeds when it did not run is worse than no gate: it converts an
// absent guarantee into a claimed one.

import { execFileSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { extract, compareRecords } from './extract.js';

// ID_STABILITY_ROOT points the gate at another repository; its tag test uses that.
const REPO_ROOT =
  process.env.ID_STABILITY_ROOT || path.resolve(import.meta.dirname, '..', '..', '..');
const SPEC_GLOB = 'spec/protocol/*.md';
const BASELINE_FILE = 'spec/requirements.json';
const DEPRECATED_FILE = 'spec/deprecated.json';
const RULE = '='.repeat(78);

function git(args) {
  return execFileSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

function latestReleaseTag() {
  try {
    // Package release tags (`@webnubs/<pkg>@<version>`, written by Changesets) are not spec
    // releases: the spec has its own version line, so only a spec tag is a baseline.
    const tag = git(['describe', '--tags', '--abbrev=0', '--exclude', '@webnubs/*']);
    return tag || null;
  } catch {
    return null;
  }
}

function baselineAt(tag) {
  try {
    const raw = git(['show', `${tag}:${BASELINE_FILE}`]);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function skip(headline, detail) {
  const lines = [
    '',
    RULE,
    `  ID STABILITY GATE: SKIPPED — NO BASELINE, NOTHING WAS VERIFIED`,
    RULE,
    `  ${headline}`,
    '',
    ...detail.map((line) => `  ${line}`),
    '',
    '  This gate protects requirement identifiers from being reused or',
    '  renumbered. It has checked nothing on this run. Do not read this',
    '  result as a green check; it becomes meaningful at the first release tag.',
    RULE,
    '',
  ];
  process.stdout.write(`${lines.join('\n')}\n`);
  process.exit(0);
}

function currentRecords() {
  const files = globSync(SPEC_GLOB, { cwd: REPO_ROOT })
    .map((file) => file.split(path.sep).join('/'))
    .sort();

  if (files.length === 0) {
    process.stderr.write(
      `no specification documents matched ${SPEC_GLOB} — refusing to report stability against an empty set\n`,
    );
    process.exit(1);
  }

  const records = [];
  for (const file of files) {
    records.push(...extract(readFileSync(path.join(REPO_ROOT, file), 'utf8'), file));
  }
  return records.sort(compareRecords);
}

function deprecatedIds() {
  try {
    const parsed = JSON.parse(readFileSync(path.join(REPO_ROOT, DEPRECATED_FILE), 'utf8'));
    const entries = Array.isArray(parsed) ? parsed : (parsed.deprecated ?? []);
    return new Set(entries.map((entry) => (typeof entry === 'string' ? entry : entry.id)));
  } catch {
    return new Set();
  }
}

function main() {
  const tag = latestReleaseTag();
  if (!tag) {
    skip('No release tag exists in this repository.', [
      '`git describe --tags --abbrev=0` produced no tag, so there is no',
      `committed baseline copy of ${BASELINE_FILE} to diff against.`,
    ]);
  }

  const baseline = baselineAt(tag);
  if (!baseline) {
    skip(`Release tag ${tag} carries no usable baseline.`, [
      `${BASELINE_FILE} is absent or unreadable at ${tag}, so there is`,
      'nothing to compare the current requirement set against.',
    ]);
  }

  const current = currentRecords();
  const currentById = new Map(current.map((record) => [record.id, record]));
  const deprecated = deprecatedIds();

  const removed = [];
  const changed = [];

  for (const before of baseline) {
    const now = currentById.get(before.id);
    if (!now) {
      if (!deprecated.has(before.id)) removed.push(before);
      continue;
    }
    if (now.text !== before.text || now.keyword !== before.keyword) {
      changed.push({ before, now });
    }
  }

  const added = current.filter((record) => !baseline.some((before) => before.id === record.id));

  process.stdout.write(
    `ID stability baseline: ${tag} (${baseline.length} requirement(s)) → working tree (${current.length})\n`,
  );

  if (added.length > 0) {
    process.stdout.write(`  added:      ${added.map((r) => r.id).join(', ')}\n`);
  }

  if (deprecated.size > 0) {
    process.stdout.write(
      `  deprecated: ${[...deprecated].sort().join(', ')} (recorded in ${DEPRECATED_FILE})\n`,
    );
  }

  for (const { before, now } of changed) {
    process.stdout.write(
      `  REVIEW ${before.id}: requirement text or keyword changed since ${tag}\n` +
        `    was: ${before.keyword} — ${before.text}\n` +
        `    now: ${now.keyword} — ${now.text}\n`,
    );
  }

  if (removed.length > 0) {
    process.stderr.write(
      `\nID STABILITY GATE FAILED — ${removed.length} identifier(s) present at ${tag} and absent now:\n`,
    );
    for (const record of removed) {
      process.stderr.write(`  ${record.id} (was ${record.source.file})\n`);
    }
    process.stderr.write(
      `\nAn identifier is never removed and never reused. Withdraw the requirement by\n` +
        `recording its identifier in ${DEPRECATED_FILE}, which keeps an already-published\n` +
        `conformance report citing it interpretable.\n`,
    );
    process.exit(1);
  }

  process.stdout.write(
    `ID stability OK — no identifier removed since ${tag}${changed.length ? `; ${changed.length} text change(s) flagged for review` : ''}\n`,
  );
}

main();
