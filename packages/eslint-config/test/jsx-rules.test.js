// The ban on markup strings reaches JSX: an `innerHTML` attribute is the same sink as the
// member assignment, written as a prop. Solid widgets are written in JSX.
import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../index.js';

const HERE = dirname(fileURLToPath(import.meta.url));

async function lint(file) {
  const eslint = new ESLint({ cwd: HERE, overrideConfigFile: true, overrideConfig: config });
  return (await eslint.lintFiles([join(HERE, file)])).flatMap((result) => result.messages);
}

describe('@webnubs/eslint-config in a .jsx file', () => {
  it('parses the file rather than skipping it', async () => {
    const messages = await lint('fixtures/violations.jsx');
    expect(messages.filter((message) => message.ruleId === null)).toEqual([]);
  });

  it('reports the innerHTML prop and the namespaced prop:innerHTML as errors', async () => {
    const messages = await lint('fixtures/violations.jsx');
    const lines = messages
      .filter((message) => message.severity === 2 && /innerHTML/i.test(message.message))
      .map((message) => message.line);
    expect(lines).toEqual(expect.arrayContaining([5, 6, 12]));
  });
});

describe('@webnubs/eslint-config srcdoc in JSX and Lit text', () => {
  it('reports the srcdoc prop in a .jsx file', async () => {
    const messages = await lint('fixtures/violations.jsx');
    const lines = messages
      .filter((message) => message.severity === 2 && /srcdoc/.test(message.message))
      .map((message) => message.line);
    expect(lines).toEqual([16]);
  });
});

describe('@webnubs/eslint-config in a .tsx file', () => {
  it('parses the file rather than skipping it', async () => {
    const messages = await lint('fixtures/violations.tsx');
    expect(messages.filter((message) => message.ruleId === null)).toEqual([]);
  });

  it('reports the innerHTML prop and the namespaced prop:innerHTML as errors', async () => {
    const messages = await lint('fixtures/violations.tsx');
    const lines = messages
      .filter((message) => message.severity === 2 && /innerHTML/i.test(message.message))
      .map((message) => message.line);
    expect(lines).toEqual(expect.arrayContaining([5, 6]));
  });
});

describe('@webnubs/eslint-config accessibility rules in JSX', () => {
  it('reports a click handler with no key handler, and an image with no alt', async () => {
    const messages = await lint('fixtures/a11y.jsx');
    const byRule = Object.fromEntries(messages.map((message) => [message.ruleId, message.line]));
    expect(byRule['jsx-a11y-x/click-events-have-key-events']).toBe(5);
    expect(byRule['jsx-a11y-x/alt-text']).toBe(6);
  });
});
