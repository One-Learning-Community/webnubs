// Runs in a real browser. That is not gold-plating.
//
// The assertion under test is "the renderer returns a real DOM node". An
// emulated DOM would satisfy that assertion by construction and tell us
// nothing, because the emulator's node is exactly as real as the emulator says
// it is. The point of the test is the interaction with the platform's own node
// types, so the platform has to be present.
//
// Scoped to the `browser` project in the root `vitest.config.ts`.

import { describe, expect, it } from 'vitest';
import { KATEX_OPTIONS, renderMathToNode } from '../src/math.js';

describe('the renderer options', () => {
  it('disables trust, gating the attribute-injection command family', () => {
    expect(KATEX_OPTIONS.trust).toBe(false);
  });

  it('sets a finite size bound where the library default is unbounded', () => {
    expect(Number.isFinite(KATEX_OPTIONS.maxSize)).toBe(true);
    expect(KATEX_OPTIONS.maxSize).toBeGreaterThan(0);
  });

  it('bounds macro expansion', () => {
    expect(Number.isFinite(KATEX_OPTIONS.maxExpand)).toBe(true);
  });

  it('predefines no macros', () => {
    expect(Object.keys(KATEX_OPTIONS.macros)).toEqual([]);
  });

  it('does not throw on a malformed expression', () => {
    expect(KATEX_OPTIONS.throwOnError).toBe(false);
  });

  it('cannot be mutated in place by a caller', () => {
    expect(Object.isFrozen(KATEX_OPTIONS)).toBe(true);
  });
});

describe('rendering produces a DOM node', () => {
  it('returns a real element node', () => {
    const node = renderMathToNode('x^2 + y^2 = z^2');
    expect(node.nodeType).toBe(Node.ELEMENT_NODE);
    expect(node).toBeInstanceOf(Element);
  });

  it('returns a node that can be attached to a live document', () => {
    const host = document.createElement('div');
    document.body.append(host);
    host.append(renderMathToNode('\\frac{1}{2}'));
    expect(host.firstElementChild).not.toBeNull();
    host.remove();
  });

  it('carries an accessible representation alongside the visual one', () => {
    // The visual layer is presentational spans; the MathML subtree is what
    // assistive technology reads. Both must be present, and the MathML is
    // renderer-generated from the TeX source — never author-supplied markup.
    const node = renderMathToNode('a + b');
    expect(node.querySelector('math')).not.toBeNull();
    expect(node.querySelector('annotation[encoding="application/x-tex"]')?.textContent).toBe(
      'a + b',
    );
  });

  it('distinguishes inline from display layout', () => {
    const inline = renderMathToNode('x', false);
    const display = renderMathToNode('x', true);
    expect(display.classList.contains('katex-display')).toBe(true);
    expect(inline.classList.contains('katex-display')).toBe(false);
  });
});

describe('a malformed expression', () => {
  it('returns an error node rather than throwing', () => {
    let node;
    expect(() => {
      node = renderMathToNode('\\frac{');
    }).not.toThrow();
    expect(node.nodeType).toBe(Node.ELEMENT_NODE);
  });

  it('puts the offending source in the error node as text, never as markup', () => {
    const node = renderMathToNode('<img src=x onerror=alert(1)>');
    // The whole subtree is text nodes and elements built by the renderer. If
    // the expression had been parsed as markup, an `img` element would exist.
    expect(node.querySelector('img')).toBeNull();
    expect(node.textContent).toContain('onerror');
  });
});

describe('macro state does not leak between fields', () => {
  it('a global definition in one call is absent from the next', () => {
    renderMathToNode('\\gdef\\leak{9999}');
    const second = renderMathToNode('\\leak');
    // An undefined control sequence renders as an error node, which is the
    // observable proof that the macro did not survive. If macros were shared,
    // this would render 9999 instead.
    expect(second.textContent).not.toContain('9999');
  });

  it('leaves the exported options object unmodified', () => {
    renderMathToNode('\\gdef\\other{1}');
    expect(Object.keys(KATEX_OPTIONS.macros)).toEqual([]);
  });
});
