// No widget carries a JSON-schema validator to a learner's page.
//
// The host checks a widget's settings against its form schema when it accepts the content
// (FORM-055), so a widget that imports `@webnubs/content-validate` ships about ten kilobytes
// gzipped to re-check what was already checked, once per widget on the page. This reads every
// tracked widget's source rather than a list of names, so a new widget is covered the day it
// is committed.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

/** Every file under a directory, recursively. */
function filesUnder(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

/** The source directories of every widget git tracks, and of every nub-kit template. */
function sourceDirectories() {
  const tracked = execFileSync(
    'git',
    ['ls-files', 'widgets/*/package.json', 'packages/nub-kit/template/*/package.json'],
    { cwd: ROOT, encoding: 'utf8' },
  )
    .split('\n')
    .filter(Boolean);
  return tracked.map((manifest) => join(ROOT, dirname(manifest), 'src'));
}

const SOURCE = /\.(js|jsx|ts|rozie)$/;
const IMPORTS_VALIDATOR = /['"]@webnubs\/content-validate(?:\/[^'"]*)?['"]/;
const DECLARES_VALIDATOR = /\bstatic\s+validate\b|^\s*validate\s*[:,]/m;

describe('no widget carries a validator (FORM-055)', () => {
  const directories = sourceDirectories();

  it('found the widgets and the templates to read', () => {
    // Anti-vacuity: a scan that found nothing passes forever.
    expect(directories.length).toBeGreaterThanOrEqual(10);
    expect(directories.some((path) => path.includes('nub-kit/template'))).toBe(true);
  });

  it('imports no @webnubs/content-validate and declares no validate', () => {
    const offenders = [];
    for (const directory of directories) {
      for (const file of filesUnder(directory).filter((path) => SOURCE.test(path))) {
        const text = readFileSync(file, 'utf8');
        if (IMPORTS_VALIDATOR.test(text) || DECLARES_VALIDATOR.test(text)) {
          offenders.push(file.slice(ROOT.length));
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
