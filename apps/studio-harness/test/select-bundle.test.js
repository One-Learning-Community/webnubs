// Which bundle a query string selects, and what it does with one nobody configured.
//
// UNDER THE `node` PROJECT, on `./open-and-publish.test.js`'s terms: every claim here is a
// claim about a returned value. The set is a stand-in rather than the application's own,
// because what is under test is the LOOKUP — a stand-in with two members exercises every
// branch, and a case written against the real set would fail the day a third bundle is
// added for reasons that have nothing to do with this file.

import { describe, expect, it, vi } from 'vitest';
import { selectBundle } from '../src/select-bundle.js';

const FIRST = { name: 'first' };
const SECOND = { name: 'second' };
const BUNDLES = { 'prompt-card': FIRST, flashcard: SECOND };

/** A logger that records rather than writing, so a diagnostic is a value. */
const recordingLogger = () => {
  const messages = [];
  return { messages, error: (message) => messages.push(message) };
};

describe('selectBundle', () => {
  it('opens the default when nothing selects otherwise', () => {
    // THE DEFAULT IS LOAD-BEARING RATHER THAN A CONVENIENCE. Two conformance gates drive
    // this application at its bare address, through markup only the fixture bundle
    // produces, so a change that made some other bundle the no-parameter answer would take
    // both gates with it while every case in this file still passed on its own terms.
    expect(selectBundle('', BUNDLES, 'prompt-card')).toBe(FIRST);
    expect(selectBundle('?something=else', BUNDLES, 'prompt-card')).toBe(FIRST);
  });

  it('opens the bundle a name selects', () => {
    expect(selectBundle('?bundle=flashcard', BUNDLES, 'prompt-card')).toBe(SECOND);
    expect(selectBundle('?bundle=prompt-card', BUNDLES, 'prompt-card')).toBe(FIRST);
  });

  it('resolves a name naming a prototype member to the default rather than to a function', () => {
    // A NAME ARRIVES FROM THE PAGE'S OWN QUERY STRING, WHICH IS TO SAY FROM OUTSIDE THIS
    // PROCESS. `BUNDLES['constructor']` is `Object` on any object that does not declare
    // one; a bare index would hand a function to the component as though a widget vendor
    // had published it, and the failure would arrive as a property read on a class.
    const logger = recordingLogger();

    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(selectBundle(`?bundle=${name}`, BUNDLES, 'prompt-card', logger)).toBe(FIRST);
    }

    expect(logger.messages).toHaveLength(4);
  });

  it('reports a name nobody configured once, to the operator, and opens the default', () => {
    const logger = recordingLogger();

    expect(selectBundle('?bundle=nothing-like-this', BUNDLES, 'prompt-card', logger)).toBe(FIRST);

    // NAMES THE CONFIGURED SET. A diagnostic that only said "unknown" would send the reader
    // to this file to find out what the choices are, and this run has the answer already.
    expect(logger.messages).toHaveLength(1);
    expect(logger.messages[0]).toContain('nothing-like-this');
    expect(logger.messages[0]).toContain('prompt-card, flashcard');
  });

  it('says nothing at all when the name is one that resolves', () => {
    // THE COMPLEMENT, AND IT IS THE HALF THAT MAKES THE CASE ABOVE MEAN SOMETHING: a
    // function that logged unconditionally would satisfy every assertion up to here.
    const logger = recordingLogger();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    selectBundle('?bundle=flashcard', BUNDLES, 'prompt-card', logger);
    selectBundle('', BUNDLES, 'prompt-card', logger);
    selectBundle('?bundle=flashcard', BUNDLES, 'prompt-card');

    expect(logger.messages).toStrictEqual([]);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
