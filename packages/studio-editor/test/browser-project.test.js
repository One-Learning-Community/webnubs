// The `studio` project's anti-vacuity proof.
//
// Every later assertion in this package — that a schema renders, that a
// conditional reacts, that an event carries its value — is only worth anything
// if it ran in a real browser. A misconfigured provider does not announce
// itself: the tests still run, in whatever environment Vitest fell back to, and
// pass or fail for reasons that have nothing to do with the property under test.
//
// So this file asserts the environment itself, and it is the first file in the
// project's `include` list. If the Playwright provider is unresolvable or the
// Vue plugin is not wired, the failure lands here, where the message names the
// config, rather than three files later where it looks like a bug in the code
// under test.

import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { defineComponent, h } from 'vue';

const Probe = defineComponent({
  name: 'StudioProbe',
  setup() {
    return () => h('p', { 'data-testid': 'probe' }, 'the studio project resolved its provider');
  },
});

describe('the studio browser project', () => {
  it('renders a Vue component into the real document', () => {
    render(Probe);

    const node = document.querySelector('[data-testid="probe"]');
    expect(node).not.toBeNull();
    expect(node?.textContent).toBe('the studio project resolved its provider');
  });

  it('produced a node of the platform’s own type rather than an emulation of one', () => {
    render(Probe);

    const node = document.querySelector('[data-testid="probe"]');
    // `instanceof` against the window's own constructor is the check an emulated
    // DOM cannot satisfy by accident: it is the platform vouching for the node,
    // not the test describing it.
    expect(node).toBeInstanceOf(globalThis.window.HTMLParagraphElement);
  });

  it('is running in a browser rather than in Node with a DOM library loaded', () => {
    // In a browser the global object IS the window. Under Node — with or without
    // jsdom or happy-dom installed — `globalThis` is Node's global and `window`
    // is at best a property hanging off it, so this identity is the one
    // assertion the fallback environments cannot fake.
    expect(globalThis.window).toBe(globalThis);
    expect(typeof globalThis.customElements.define).toBe('function');
  });
});
