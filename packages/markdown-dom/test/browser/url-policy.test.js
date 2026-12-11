// The two URL properties, and the measured bypass that is the reason for the second.
//
// The fixture in `resolves a reference definition through the same check` is transcribed
// verbatim from the analog's header. It is not an illustration. It was MEASURED that
// a `linkReference` node carries no url at all and the decoded dangerous scheme sits on
// the `definition` node instead, so a renderer that checks `link` and `image` and then
// resolves references by lookup emits an address it never tested. A re-derived renderer
// re-opens exactly that, which is why the fixture travels with the code rather than
// being rewritten to taste.
//
// EVERY NEGATIVE HERE HAS A POSITIVE BESIDE IT. "No address was emitted" is satisfied by
// a renderer that emits no addresses at all, by a fixture that parsed to nothing, and by
// a reference path that was never walked. Each case below is paired with one that must
// emit, or with an observation of the policy actually being asked.

import { describe, expect, it } from 'vitest';
import { parseBlock } from '@webnubs/markdown';
import { renderMarkdown } from '../../src/render.js';

const HTTPS = 'https://a.test/page';
const IMAGE = 'https://a.test/i.png';

/** The TEXT-011 shape: membership of the decoded scheme in the permitted set. */
const PERMITTED_SCHEMES = new Set(['https:']);
const httpsOnly = (url) => {
  try {
    return PERMITTED_SCHEMES.has(new URL(url).protocol);
  } catch {
    return false;
  }
};

/** A policy that answers the same way and records what it was asked. */
function recording(answer = httpsOnly) {
  const asked = [];
  const policy = (url) => {
    asked.push(url);
    return answer(url);
  };
  return { asked, policy };
}

/** Every `href` and `src` anywhere in the rendered tree: what the browser receives. */
function addresses(node) {
  if (node === null) return [];
  const box = document.createElement('div');
  box.append(node);
  const found = [];
  for (const element of box.querySelectorAll('*')) {
    for (const name of element.getAttributeNames()) found.push([name, element.getAttribute(name)]);
  }
  return found.filter(([name]) => name === 'href' || name === 'src').map(([, value]) => value);
}

/** The whole rendered markup, for the "never leaks anywhere" assertion. */
function markup(node) {
  const box = document.createElement('div');
  if (node !== null) box.append(node);
  return box.getHTML();
}

const FOUR_ADDRESSES = [
  `[inline](${HTTPS})`,
  '',
  `![inline](${IMAGE})`,
  '',
  '[reference][a] and ![reference][b]',
  '',
  `[a]: ${HTTPS}`,
  `[b]: ${IMAGE}`,
].join('\n');

describe('markdown-dom url policy', () => {
  it('emits no address at all when the caller supplies no policy', () => {
    const result = renderMarkdown(parseBlock(FOUR_ADDRESSES));
    expect(addresses(result)).toEqual([]);
  });

  it('emits all four when the same document is rendered with a policy that admits them', () => {
    // The positive half. Without it the case above passes for a document with no links
    // in it, for a parser that produced nothing, and for a renderer with no anchor
    // branch at all.
    const result = renderMarkdown(parseBlock(FOUR_ADDRESSES), { urlPolicy: httpsOnly });
    expect(addresses(result).sort()).toEqual([HTTPS, HTTPS, IMAGE, IMAGE].sort());
  });

  it('never leaks a refused address into a value or a static string either', () => {
    // Stronger than "no href was bound": the address must not appear ANYWHERE in the
    // rendered output, including as link text or as a class name.
    expect(markup(renderMarkdown(parseBlock(FOUR_ADDRESSES)))).not.toContain('a.test');
  });

  it('still renders the text of a refused link, so the refusal is visible', () => {
    const result = renderMarkdown(parseBlock('[the label](https://a.test)'));
    const html = markup(result);
    expect(html).toContain('the label');
    expect(html).toContain('<span class=');
    expect(html).not.toContain('href');
  });

  it('admits a permitted scheme and refuses a dangerous one in the same document', () => {
    const result = renderMarkdown(parseBlock(`[ok](${HTTPS}) [no](javascript:alert(1))`), {
      urlPolicy: httpsOnly,
    });
    expect(addresses(result)).toEqual([HTTPS]);
  });

  it('resolves a reference definition through the same check — the measured bypass', () => {
    // VERBATIM from the measured case. The dangerous scheme is entity-encoded in the SOURCE and
    // the parser hands the renderer the decoded form on the definition node, while the
    // linkReference node carries no url whatsoever.
    const tree = parseBlock('[x][ref]\n\n[ref]: &#106;avascript:alert(1)');
    const { asked, policy } = recording();

    const result = renderMarkdown(tree, { urlPolicy: policy });

    expect(addresses(result)).toEqual([]);
    // AND THE CHECK ACTUALLY RAN ON THE DECODED ADDRESS. Without this the case is
    // satisfied by a renderer that refuses every reference without looking at one, which
    // is a different implementation with a different bug.
    // eslint-disable-next-line no-script-url -- the decoded address, asserted refused.
    expect(asked).toEqual(['javascript:alert(1)']);
  });

  it('renders a reference definition that carries a permitted scheme', () => {
    // The symmetric half of the case above, so refusing all references does not pass.
    const result = renderMarkdown(parseBlock(`[x][ref]\n\n[ref]: ${HTTPS}`), {
      urlPolicy: httpsOnly,
    });
    expect(addresses(result)).toEqual([HTTPS]);
  });

  it('applies the same check to an image reference', () => {
    const dangerous = parseBlock('![x][ref]\n\n[ref]: &#106;avascript:alert(1)');
    const { asked, policy } = recording();
    expect(addresses(renderMarkdown(dangerous, { urlPolicy: policy }))).toEqual([]);
    // eslint-disable-next-line no-script-url -- the decoded address, asserted refused.
    expect(asked).toEqual(['javascript:alert(1)']);

    const safe = parseBlock(`![x][ref]\n\n[ref]: ${IMAGE}`);
    expect(addresses(renderMarkdown(safe, { urlPolicy: httpsOnly }))).toEqual([IMAGE]);
  });

  it('resolves a reference whose identifier differs in case', () => {
    const result = renderMarkdown(parseBlock(`[x][REF]\n\n[ref]: ${HTTPS}`), {
      urlPolicy: httpsOnly,
    });
    expect(addresses(result)).toEqual([HTTPS]);
  });

  it('renders a reference with no definition as refused rather than throwing', () => {
    const { asked, policy } = recording();
    const result = renderMarkdown(parseBlock('[x][missing]'), { urlPolicy: policy });
    expect(addresses(result)).toEqual([]);
    // Nothing to ask about: the lookup missed, so no candidate reached the policy.
    expect(asked).toEqual([]);
  });

  it('lets the first declaration of an identifier win, as CommonMark requires', () => {
    // Document order AND a conditional write. With an unconditional write the last
    // definition survives; with a reversed walk the first one written is the last in the
    // document. Three declarations distinguish both mistakes from the correct answer.
    const first = 'https://first.test/';
    const second = 'https://second.test/';
    const third = 'https://third.test/';
    const result = renderMarkdown(
      parseBlock(`[x][ref]\n\n[ref]: ${first}\n\n[ref]: ${second}\n\n[ref]: ${third}`),
      { urlPolicy: httpsOnly },
    );
    expect(addresses(result)).toEqual([first]);
  });

  it('resolves each identifier independently when two are declared twice', () => {
    // First-wins is per identifier, not per document: a walk that stopped at the first
    // definition of ANY identifier would fail here.
    const first = 'https://first.test/';
    const second = 'https://second.test/';
    const third = 'https://third.test/';
    const result = renderMarkdown(
      parseBlock(
        [
          '[x][a] and [y][b]',
          '',
          `[a]: ${first}`,
          `[b]: ${second}`,
          `[a]: ${third}`,
          `[b]: ${third}`,
        ].join('\n'),
      ),
      { urlPolicy: httpsOnly },
    );
    expect(addresses(result)).toEqual([first, second]);
  });

  it('asks the policy once per candidate address and never for a refused one twice', () => {
    const { asked, policy } = recording();
    renderMarkdown(parseBlock(FOUR_ADDRESSES), { urlPolicy: policy });
    expect(asked).toEqual([HTTPS, IMAGE, HTTPS, IMAGE]);
  });

  it('refuses a policy that answers with something other than a boolean', () => {
    // `(u) => u.match(/^https:/)` is the policy somebody writes, and it answers with an
    // array or with null. A truthiness test would give the right answer here by accident
    // and refuse everything for a policy that answers 0 or ''.
    expect(() =>
      renderMarkdown(parseBlock(`[x](${HTTPS})`), { urlPolicy: (url) => url.match(/^https:/) }),
    ).toThrowError(/answered with object rather than a boolean/);
  });

  it('refuses a policy that is not a function at all', () => {
    expect(() => renderMarkdown(parseBlock('x'), { urlPolicy: true })).toThrowError(
      /`urlPolicy` that is not a function/,
    );
  });

  it('refuses an option key it does not accept, naming it', () => {
    // The transcription hazard: the analog names this argument `isAllowedUrl`. A call
    // site copied across would otherwise leave the default in place and refuse every
    // address in the document, silently and safely and invisibly.
    expect(() =>
      renderMarkdown(parseBlock(`[x](${HTTPS})`), { isAllowedUrl: () => true }),
    ).toThrowError(/does not accept the option "isAllowedUrl"/);
  });
});
