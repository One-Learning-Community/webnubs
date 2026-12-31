import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { settingsRows } from '../lib/settings.js';

const WIDGETS = new URL('../../widgets/', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, WIDGETS), 'utf8'));
const rowsOf = (widget) =>
  settingsRows(read(`${widget}/form-schema.json`), read(`${widget}/authoring/en.json`));

const field = (over = {}, grout = {}) => ({
  type: 'object',
  required: [],
  properties: {
    title: {
      type: 'string',
      'x-grout': { field: 'string', label: 'title.label', ...grout },
      ...over,
    },
  },
});

describe('settingsRows', () => {
  it('lists true or false in the order its form shows it', () => {
    const rows = rowsOf('true-false');
    expect(rows.map((row) => row.path)).toEqual([
      'statement',
      'answer',
      'trueFeedback',
      'falseFeedback',
      'maxAttempts',
    ]);
    expect(rows.filter((row) => row.required).map((row) => row.path)).toEqual([
      'statement',
      'answer',
    ]);
    expect(rows[0]).toMatchObject({ label: 'Statement', type: 'inline Markdown' });
    expect(rows[1].type).toBe('one of: true, false');
    expect(rows[1].default).toBeUndefined();
    expect(rows[4].type).toBe('whole number');
  });

  it('names a repeated group’s fields by their list, each after the list itself', () => {
    const paths = rowsOf('mcq').map((row) => row.path);
    expect(paths.slice(0, 5)).toEqual([
      'stem',
      'options',
      'options[].id',
      'options[].label',
      'options[].correct',
    ]);
  });

  it('names an asset’s members by the asset', () => {
    const rows = rowsOf('image-hotspots');
    expect(rows.find((row) => row.path === 'image')).toMatchObject({
      type: 'file',
      required: true,
    });
    expect(rows.find((row) => row.path === 'image.alt')).toMatchObject({
      type: 'text',
      required: true,
    });
  });

  it('reaches a list inside an asset', () => {
    expect(rowsOf('video').map((row) => row.path)).toContain('video.tracks[].lang');
  });

  it('spells out the parts of a widget’s own field', () => {
    expect(rowsOf('image-hotspots').find((row) => row.path === 'regions[].placement').type).toBe(
      'object: x, y, width, height, rounding',
    );
  });

  it('keeps a default that is false', () => {
    expect(rowsOf('fill-blanks').find((row) => row.path === 'caseSensitive').default).toBe(false);
  });

  it('refuses a label or a description nobody wrote, naming the key', () => {
    expect(() => settingsRows(field(), {})).toThrow(/title\.label/);
    expect(() =>
      settingsRows(field({}, { description: 'title.description' }), { 'title.label': 'Title' }),
    ).toThrow(/title\.description/);
  });

  it('refuses a field it does not know, naming it and where it is', () => {
    const messages = { 'title.label': 'Title' };
    expect(() => settingsRows(field({}, { field: 'colour' }), messages)).toThrow(/"colour".*title/);
    expect(() => settingsRows(field({ 'x-grout': undefined }), messages)).toThrow(/title/);
  });

  it('refuses a choice, a file or a schema with nothing in it', () => {
    const messages = { 'title.label': 'Title' };
    expect(() => settingsRows(field({}, { field: 'enum' }), messages)).toThrow(/title/);
    expect(() => settingsRows(field({}, { field: 'asset-ref' }), messages)).toThrow(/title/);
    expect(() => settingsRows({ type: 'object' }, messages)).toThrow(/no settings/);
  });

  it('reads every widget in the repository', () => {
    const widgets = readdirSync(WIDGETS, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(widgets.length).toBeGreaterThanOrEqual(12);
    for (const widget of widgets) expect(rowsOf(widget).length, widget).toBeGreaterThan(0);
  });
});
