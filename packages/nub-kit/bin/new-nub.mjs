#!/usr/bin/env node
// Generate a new nub (a widget package) from the kit's template.
//
//   node packages/nub-kit/bin/new-nub.mjs <name> [--title <text>] [--into <dir>]
//                                         [--framework lit|solid|rozie]
//
// Copies `packages/nub-kit/template/shared/` and then `template/<framework>/` (Lit by default)
// into `<into>/<name>/`, substituting three tokens in every
// file — `__NUB_NAME__` (the tag, `acme-true-false`), `__NUB_CLASS__` (the class,
// `AcmeTrueFalse`) and `__NUB_TITLE__` (the human title, `True false`) — and renaming
// `*.tmpl` files to drop the suffix. `--into` defaults to the repository's `widgets/`.
// Generated into that default, it also names the widget in the root vitest.config.ts.
//
// A name is a vendor prefix and at least one more word (MODULE-012): `acme-` is the vendor,
// `true-false` the widget. The prefix is whatever the vendor's is; nothing here favours one.
//
// NEVER OVERWRITES, AND WRITES NOTHING ON A REFUSAL OR A FAILURE. Everything is validated
// before the filesystem is touched. The nub is then written into a temporary sibling
// directory and renamed into place only once it is complete and carries no leftover token,
// so a half-generated nub never exists under its real name.
//
// The name is checked against a closed pattern that admits no separator and no dot, so it
// cannot choose a path outside `<into>`. The title is checked against a closed set with no
// quote and no backslash, so substituting it cannot break out of the JSON string it lands in.
//
// Exit codes: 0 on success, 2 on a usage error or a refusal.

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { registerWidget } from '../src/vitest-entries.mjs';

const KIT = resolve(import.meta.dirname, '..');
const TEMPLATE = join(KIT, 'template');
const FRAMEWORKS = Object.freeze(['lit', 'solid', 'rozie']);
const REPO = resolve(KIT, '..', '..');

const NAME_PATTERN = /^[a-z][a-z0-9]*-[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const NAME_MAX = 50;
const TITLE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ,.()-]{0,59}$/;
const TOKEN = '__NUB_';

const USAGE =
  'Usage: node packages/nub-kit/bin/new-nub.mjs <name> [--title <text>] [--into <dir>] ' +
  `[--framework ${FRAMEWORKS.join('|')}]`;

/** @param {string} message */
function refuse(message) {
  process.stderr.write(`new-nub: ${message}\n${USAGE}\n`);
  process.exit(2);
}

/**
 * @param {string[]} argv
 * @returns {{name: string, title: string | undefined, into: string | undefined, framework: string}}
 */
function parseArgs(argv) {
  let name;
  let title;
  let into;
  let framework = 'lit';
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--title' || arg === '--into' || arg === '--framework') {
      const value = argv[index + 1];
      if (value === undefined) refuse(`${arg} needs a value.`);
      if (arg === '--title') title = value;
      else if (arg === '--into') into = value;
      else framework = value;
      index += 1;
    } else if (arg.startsWith('-')) {
      refuse(`unknown option ${arg}.`);
    } else if (name === undefined) {
      name = arg;
    } else {
      refuse(`unexpected argument ${arg}.`);
    }
  }
  if (name === undefined) refuse('a nub name is required.');
  if (!FRAMEWORKS.includes(framework)) {
    refuse(
      `"${framework}" is not a framework. Choose ${FRAMEWORKS.slice(0, -1).join(', ')} or ${FRAMEWORKS.at(-1)}.`,
    );
  }
  return { name, title, into, framework };
}

/** `acme-true-false` → `True false`: the vendor prefix is dropped. */
function defaultTitle(name) {
  const words = name
    .slice(name.indexOf('-') + 1)
    .split('-')
    .join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** `acme-true-false` → `AcmeTrueFalse`. */
function className(name) {
  return name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/** Every file under `dir`, relative to it, in sorted order. */
function walkSorted(dir, prefix = '') {
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  const files = [];
  for (const entry of entries) {
    const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) files.push(...walkSorted(join(dir, entry.name), relative));
    else if (entry.isFile()) files.push(relative);
  }
  return files;
}

/**
 * Inside this repository's widgets/, name the widget in the root vitest.config.ts so the root
 * `pnpm test` runs its browser tests. Elsewhere, nothing to do. Answers what to tell the user.
 */
function vitestNote(into, name) {
  if (into !== join(REPO, 'widgets')) return '';
  const config = join(REPO, 'vitest.config.ts');
  const before = existsSync(config) ? readFileSync(config, 'utf8') : '';
  const { text, added } = registerWidget(before, name);
  if (added === true) {
    writeFileSync(config, text);
    return 'Named it in the root vitest.config.ts (BROWSER_INCLUDE and projects), so the root `pnpm test` runs it.\n\n';
  }
  if (added === false) return '';
  return (
    'Also name the widget in the root vitest.config.ts, in BROWSER_INCLUDE and in projects, as the\n' +
    'other kit widgets are: this one has no kit section to add it to.\n\n'
  );
}

function main() {
  const { name, title: givenTitle, into: givenInto, framework } = parseArgs(process.argv.slice(2));

  if (name.length > NAME_MAX || !NAME_PATTERN.test(name)) {
    refuse(
      `"${name}" is not a valid nub name. A widget name carries its vendor's prefix ` +
        `(MODULE-012) and at least one more word: lowercase words of letters and digits joined ` +
        `by single hyphens, the first two starting with a letter, at most ${NAME_MAX} characters: ` +
        `acme-true-false.`,
    );
  }

  const title = givenTitle ?? defaultTitle(name);
  if (!TITLE_PATTERN.test(title)) {
    refuse(
      `"${title}" is not a valid title. Use letters, digits, spaces and , . ( ) -, ` +
        'starting with a letter or digit, at most 60 characters.',
    );
  }

  const into = resolve(givenInto ?? join(REPO, 'widgets'));
  const target = join(into, name);
  if (existsSync(target)) refuse(`${target} already exists. The generator never overwrites.`);

  const tokens = [
    ['__NUB_NAME__', name],
    ['__NUB_CLASS__', className(name)],
    ['__NUB_TITLE__', title],
  ];

  mkdirSync(into, { recursive: true });
  const staging = join(into, `.${name}.tmp-${randomBytes(6).toString('hex')}`);

  try {
    const sources = ['shared', framework].flatMap((dir) =>
      walkSorted(join(TEMPLATE, dir)).map((file) => ({ file, from: join(TEMPLATE, dir, file) })),
    );
    for (const { file, from } of sources) {
      let text = readFileSync(from, 'utf8');
      for (const [token, value] of tokens) text = text.split(token).join(value);
      if (text.includes(TOKEN)) {
        throw new Error(`${file} still carries a ${TOKEN} token after substitution.`);
      }
      const out = join(staging, file.endsWith('.tmpl') ? file.slice(0, -'.tmpl'.length) : file);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, text);
    }
    if (existsSync(target)) throw new Error(`${target} appeared while generating.`);
    renameSync(staging, target);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    process.stderr.write(`new-nub: generation failed, nothing written. ${error.message}\n`);
    process.exit(2);
  }

  process.stdout.write(
    `Generated ${name} (${className(name)}, "${title}") in ${target}\n\n${vitestNote(into, name)}` +
      'Next:\n' +
      '  pnpm install\n' +
      `  pnpm --filter ${name} test\n`,
  );
}

main();
