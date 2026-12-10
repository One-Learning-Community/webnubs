// The vanilla reference widget adds its sheet to its root's adopted sheets; it does not
// replace the list.
//
// widget-base's host-absent banner appends its own constructed sheet to the widget's root.
// A widget that then ASSIGNS `adoptedStyleSheets = [own]` drops the banner's styles. Third
// parties copy this fixture, so it shows the appending form.
//
// `renderShell` is called on a stand-in `this` with a stand-in document, because Node has no
// custom elements or DOM: what is checked is what it does to the adopted list.

import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const VANILLA = join(import.meta.dirname, '..', 'fixtures/reference-vanilla-widget/1.0.0/index.js');

let renderShell;

class FakeSheet {
  replaceSync(text) {
    this.text = text;
  }
}

function fakeNode() {
  return { setAttribute() {}, addEventListener() {} };
}

beforeAll(async () => {
  globalThis.HTMLElement ??= class {};
  globalThis.document ??= { createElement: fakeNode };
  const { WidgetClass } = await import(pathToFileURL(VANILLA).href);
  renderShell = WidgetClass.prototype.renderShell;
});

function standIn(adopted) {
  return {
    label: 'toggle',
    ownerDocument: { defaultView: { CSSStyleSheet: FakeSheet } },
    shadowRoot: { childElementCount: 0, adoptedStyleSheets: adopted, replaceChildren() {} },
    toggle() {},
  };
}

describe('the vanilla reference widget adopts its sheet by appending', () => {
  it('keeps a sheet already adopted into its root, and adds its own after it', () => {
    const banner = new FakeSheet();
    const element = standIn([banner]);

    renderShell.call(element);

    const adopted = element.shadowRoot.adoptedStyleSheets;
    expect(adopted).toHaveLength(2);
    expect(adopted[0]).toBe(banner);
    expect(adopted[1]).toBeInstanceOf(FakeSheet);
    expect(adopted[1].text).toContain(':host');
  });
});
