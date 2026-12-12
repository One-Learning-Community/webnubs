// A token value is one typed CSS value, checked against a grammar rather than a denylist, and
// the host and author layers are combined by one function every host calls.
import { describe, expect, it } from 'vitest';

import {
  SYNTAX_OF,
  TOKEN_TYPES,
  isTokenValue,
  resolveTokens,
  typeOfSyntax,
} from '../src/tokens.js';

describe('the four token types', () => {
  it('map to CSS syntaxes and back', () => {
    expect(TOKEN_TYPES).toEqual(['color', 'length', 'time', 'number', 'font-family']);
    for (const type of TOKEN_TYPES) expect(typeOfSyntax(SYNTAX_OF[type])).toBe(type);
    expect(typeOfSyntax('<url>')).toBeUndefined();
  });
});

describe('isTokenValue', () => {
  it.each([
    ['color', '#154a9e'],
    ['color', '#fff'],
    ['color', '#15a9e0cc'],
    ['color', 'rgb(21 74 158)'],
    ['color', 'rgba(21, 74, 158, 0.5)'],
    ['color', 'hsl(215deg 77% 35%)'],
    ['color', 'oklch(0.45 0.15 260)'],
    ['color', 'rebeccapurple'],
    ['color', 'transparent'],
    ['color', 'Canvas'],
    ['length', '8px'],
    ['length', '0.5rem'],
    ['length', '0'],
    ['length', '-2px'],
    ['time', '120ms'],
    ['time', '0.2s'],
    ['number', '1.5'],
    ['number', '600'],
    ['font-family', 'system-ui'],
    [
      'font-family',
      "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    ],
    ['font-family', '"Atkinson Hyperlegible", serif'],
  ])('accepts %s %s', (type, value) => expect(isTokenValue(type, value)).toBe(true));

  it.each([
    ['color', 'url(https://x.example/a.png)'],
    ['color', 'var(--x)'],
    ['color', 'red; background: blue'],
    ['color', 'red /* x */'],
    ['color', 'notacolour'],
    ['color', ''],
    ['color', 42],
    ['color', 'rgb(1 2 3); x'],
    ['color', 'attr(x)'],
    ['length', '8'],
    ['length', 'calc(1px + 2px)'],
    ['length', '8px 4px'],
    ['length', 'inherit'],
    ['time', '120'],
    ['number', '1.5px'],
    ['number', `${'1'.repeat(129)}`],
    ['shadow', '1px'],
    ['font-family', 'url(x.woff)'],
    ['font-family', "'a', var(--x)"],
    ['font-family', "'unclosed"],
    ['font-family', 'serif;color:red'],
    ['font-family', "'a\\'b'"],
  ])('refuses %s %j', (type, value) => expect(isTokenValue(type, value)).toBe(false));

  it('accepts CSS-wide keywords only when asked (defaults)', () => {
    expect(isTokenValue('color', 'inherit', { allowKeywords: true })).toBe(true);
    expect(isTokenValue('length', 'unset', { allowKeywords: true })).toBe(true);
    expect(isTokenValue('color', 'inherit')).toBe(false);
  });
});

describe('resolveTokens', () => {
  const declared = [
    { name: '--wn-accent', syntax: '<color>' },
    { name: '--wn-space-sm', syntax: '<length>' },
  ];

  it('layers the author over the host', () => {
    expect(
      resolveTokens(declared, {
        host: { '--wn-accent': '#000000', '--wn-space-sm': '4px' },
        author: { '--wn-accent': '#ff0000' },
      }).values,
    ).toEqual({ '--wn-accent': '#ff0000', '--wn-space-sm': '4px' });
  });

  it('drops the author layer when the host switched author theming off', () => {
    expect(
      resolveTokens(declared, {
        host: {},
        author: { '--wn-accent': '#ff0000' },
        authorTheming: false,
      }).values,
    ).toEqual({});
  });

  it('applies no colour when the learner asks for more contrast', () => {
    expect(
      resolveTokens(declared, {
        host: { '--wn-accent': '#000000' },
        author: { '--wn-space-sm': '12px' },
        contrast: 'more',
      }).values,
    ).toEqual({ '--wn-space-sm': '12px' });
  });

  it('ignores, and names, an undeclared token and an invalid value', () => {
    const { values, diagnostics } = resolveTokens(declared, {
      author: { '--wn-unknown': '#fff', '--wn-accent': 'url(x)' },
    });
    expect(values).toEqual({});
    expect(diagnostics).toEqual([
      'author token --wn-unknown is not declared by this widget; ignored.',
      'author token --wn-accent: "url(x)" is not a <color>; ignored.',
    ]);
  });

  it('treats a missing or malformed layer as empty, and a declaration it cannot read as absent', () => {
    expect(resolveTokens(undefined, { author: { '--wn-accent': '#fff' } }).values).toEqual({});
    expect(resolveTokens(declared, { author: 'nonsense', host: null }).values).toEqual({});
    expect(
      resolveTokens([{ name: '--x', syntax: '<url>' }], { author: { '--x': '#fff' } }).values,
    ).toEqual({});
  });
});
