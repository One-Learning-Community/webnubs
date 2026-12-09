// What the listener will and will not read off the disk.
//
// `safeJoin` decides, for every one of the server's four routes, whether a request
// path stays inside the directory that route serves. `assertBindIsPermitted`'s
// docstring states the guarantee this file is here to make true: "Path containment
// (`safeJoin`) bounds what can be read to the served roots." Until the real-path step
// landed that sentence was a description of an intention — the check was lexical and
// the read that followed it was not.
//
// THESE CASES LIVE IN A VITEST NODE SPEC AND NOT IN THE PLAYWRIGHT DIRECTORY, for
// three reasons. They need no browser: the subject is an HTTP response, not a page.
// They need a real listener and a real filesystem, so they cannot be unit tests over
// `safeJoin` alone — the defect was precisely that `safeJoin` and `sendFile` disagreed,
// and only a real request crosses both. And the Playwright web server serves one fixed
// root that no test may reshape, whereas every case here needs a tree built for it.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the Playwright
// directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`.
//
// THE FILE HAS SINCE GROWN TWO MORE DESCRIBE BLOCKS, and they are here for the reason
// the containment cases are: they cover `src/server.js` as a LIBRARY, on paths
// `bin/cli.js` does not take. `@webnubs/conformance/server` is a published entry point,
// so the binary is not the only caller — and both defects those blocks pin were missed by
// every existing control precisely because every existing control drives the binary. One
// covers binding to an address `LOOPBACK_HOSTS` permits but the listener could not
// survive; the other covers a widget-chosen file name reaching a string substitution as a
// replacement pattern. Each block carries its own head comment recording what was
// observed before the fix.

import { request } from 'node:http';
import { connect } from 'node:net';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  DEFINE_BINDING_NAME,
  LOOPBACK_HOSTS,
  renderHarnessPage,
  resolveSubstrate,
  startServer,
} from '@webnubs/conformance/server';

/** The string that must never leave the machine through this listener. */
const SECRET = 'SECRET-OUTSIDE-ROOT';

/** The string an ordinary file inside the served root is allowed to return. */
const INSIDE = 'INSIDE-THE-ROOT';

/** A widget module well-formed enough for `startServer` to accept the path. */
const WIDGET_SOURCE = [
  "export const suggestedTagName = 'acme-containment';",
  'export class WidgetClass extends HTMLElement {}',
  '',
].join('\n');

/**
 * One request, with the path sent exactly as written.
 *
 * `fetch` normalises a URL before it sends it, which would resolve `..` segments in
 * this process and mean the traversal cases never reached the server at all. The raw
 * client does not, so what the server parses is what the case wrote.
 *
 * The host is a parameter with the IPv4 loopback as its default, so every containment
 * case below reads exactly as it did before. The one case that passes anything else is
 * the IPv6 bind case, whose entire subject is the other address family.
 *
 * `headers` overrides what is sent, and it is how the authority cases send a `Host`
 * that does not match the address they connect to — which is the whole shape of the
 * rebinding vector: the connection is genuinely local, and the name it claims is not.
 *
 * @param {number} port
 * @param {string} path
 * @param {string} [host]
 * @param {Record<string, string>} [headers]
 * @returns {Promise<{status: number, body: string}>}
 */
function get(port, path, host = '127.0.0.1', headers = undefined) {
  return new Promise((resolvePromise, rejectPromise) => {
    const call = request({ host, port, path, method: 'GET', headers }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () =>
        resolvePromise({
          status: response.statusCode,
          body: Buffer.concat(chunks).toString('utf8'),
        }),
      );
    });
    call.on('error', rejectPromise);
    call.end();
  });
}

describe('nothing outside the served root is readable over the listener', () => {
  /** @type {string} */ let scratch;
  /** @type {string} */ let served;
  /** @type {{port: number, close: () => Promise<void>}} */ let server;
  /** @type {{port: number, close: () => Promise<void>}} */ let throughLink;

  beforeAll(async () => {
    // The exact layout the 2026-08-14 verification reproduced, plus the two controls
    // that make the fix attributable to refusing *escape* rather than to refusing links.
    scratch = mkdtempSync(join(tmpdir(), 'webnubs-containment-'));
    served = join(scratch, 'dist');
    mkdirSync(served);

    writeFileSync(join(scratch, 'outside-secret.txt'), SECRET);
    writeFileSync(join(served, 'index.js'), WIDGET_SOURCE);
    writeFileSync(join(served, 'plain.txt'), INSIDE);
    // The escape: an ordinary symbolic link, of the kind `npm pack` and tar both
    // preserve, pointing one level out of the directory the operator named.
    symlinkSync(join(scratch, 'outside-secret.txt'), join(served, 'link.txt'));
    // The first adjacency control: a link that stays inside the root.
    symlinkSync(join(served, 'plain.txt'), join(served, 'inside-link.txt'));
    // The second: a root reached *through* a link.
    symlinkSync(served, join(scratch, 'dist-link'));

    server = await startServer({ port: 0, widget: join(served, 'index.js') });
    throughLink = await startServer({
      port: 0,
      widget: join(scratch, 'dist-link', 'index.js'),
    });
  });

  afterAll(async () => {
    // Both closes and the removal run even when a case fails, so a failure leaves no
    // listener holding the port and no tree on the disk.
    if (server) await server.close();
    if (throughLink) await throughLink.close();
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  it('refuses a symbolic link inside the root that points outside it', async () => {
    const response = await get(server.port, '/widget/link.txt');

    // TWO ASSERTIONS, NOT ONE. A status check alone would pass against a server that
    // returned the file's contents under a 404, which is exactly the distinction that
    // matters when the subject is disclosure.
    expect(response.status, `body was: ${response.body}`).not.toBeLessThan(300);
    expect(response.body).not.toContain(SECRET);
  });

  it('serves an ordinary file inside the root', async () => {
    // The positive control. Without it, every refusal above is equally well explained
    // by a server that had stopped serving anything at all.
    const response = await get(server.port, '/widget/plain.txt');

    expect(response.status).toBe(200);
    expect(response.body).toBe(INSIDE);
  });

  it('serves a symbolic link inside the root that points to another file inside it', async () => {
    // The fix must refuse escape, not links. Refusing every link is the likeliest wrong
    // way to close this, and it would break widget distributions that use links legitimately.
    const response = await get(server.port, '/widget/inside-link.txt');

    expect(response.status, `body was: ${response.body}`).toBe(200);
    expect(response.body).toBe(INSIDE);
  });

  it('serves files under a root that is itself reached through a symbolic link', async () => {
    // The second likeliest wrong way to close this: resolve the target and compare it
    // against an unresolved root, so a linked root contains nothing. NOT HYPOTHETICAL —
    // on macOS the operating system's temporary directory is itself a symbolic link
    // (`/var` → `/private/var`), so that mistake would fail every run under a temporary
    // directory rather than failing visibly in one case.
    const response = await get(throughLink.port, '/widget/plain.txt');

    expect(response.status, `body was: ${response.body}`).toBe(200);
    expect(response.body).toBe(INSIDE);
  });

  it('refuses dot-dot traversal, plain and percent-encoded', async () => {
    const plain = await get(server.port, '/widget/../outside-secret.txt');
    const encoded = await get(server.port, '/widget/%2e%2e%2foutside-secret.txt');

    expect(plain.status, `body was: ${plain.body}`).not.toBeLessThan(300);
    expect(plain.body).not.toContain(SECRET);
    expect(encoded.status, `body was: ${encoded.body}`).not.toBeLessThan(300);
    expect(encoded.body).not.toContain(SECRET);
  });

  it('refuses a path that does not exist without throwing out of the handler', async () => {
    const missing = await get(server.port, '/widget/no-such-file.txt');
    expect(missing.status).toBe(404);

    // A throw inside the request handler ends the response and can end the process. The
    // only way to tell that apart from a refusal is to ask the server for something else
    // afterwards and see whether it still answers.
    const after = await get(server.port, '/widget/plain.txt');
    expect(after.status, 'The server stopped answering after the missing-path request.').toBe(200);
    expect(after.body).toBe(INSIDE);
  });
});

/** The IPv6 loopback literal. `LOOPBACK_HOSTS` in src/server.js lists it as permitted. */
const IPV6_LOOPBACK = '::1';

/** The generated page, which every permitted bind address has to be able to serve. */
const HARNESS_PATH = '/harness.html';

/**
 * The conditions under which this machine has no IPv6 loopback to bind to. A bind that
 * fails for one of these was never a test of anything, and it is skipped rather than
 * passed.
 */
const NO_IPV6_CODES = new Set(['EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EINVAL', 'EPROTONOSUPPORT']);

describe('every bind address the package permits survives its own first request', () => {
  // WHAT WAS OBSERVED AGAINST THE UNMODIFIED CODE, on 2026-08-14 (review finding CR-02).
  // `startServer({ port: 0, host: '::1' })` reported `url: "http://::1:64423"` — an
  // unbracketed IPv6 literal, which is not a parseable URL, so `new URL(started.url)`
  // threw `TypeError: Invalid URL` before any request was issued. A caller handing that
  // string to a browser driver as a base address fails there, and the failure looks like
  // a driver problem. Issuing one correctly-bracketed request then hit the second half:
  // the request listener built its parsing base by interpolating the bind address, so it
  // threw `TypeError: Invalid URL` (`ERR_INVALID_URL`) synchronously inside the `http`
  // request listener — an uncaught exception, so the response never ended and the process
  // died on the first request.
  //
  // WHY NO EXISTING CONTROL CAUGHT IT. Every existing control drives `bin/cli.js`, and
  // that file hardcodes the IPv4 loopback address and deliberately ships no host flag
  // (its own header comment says so). This is a defect in the library surface the binary
  // does not use — `@webnubs/conformance/server` is a published entry point, and
  // `LOOPBACK_HOSTS` names this address as permitted in the package's own source. A
  // package that documents a configuration which kills the process on its first use has
  // a defect whether or not its own binary reaches it.

  it('answers over the IPv6 loopback and is still answering afterwards', async (ctx) => {
    let started;
    try {
      started = await startServer({ port: 0, host: IPV6_LOOPBACK });
    } catch (error) {
      if (NO_IPV6_CODES.has(error?.code)) {
        ctx.skip(
          true,
          `this machine has no IPv6 loopback to bind to (${error.code}), so NOTHING WAS ` +
            'VERIFIED by this case. It is a skip, not a pass: the defect it exists to catch ' +
            'is neither present nor absent as far as this run is concerned.',
        );
      }
      throw error;
    }

    try {
      // 1. The half that fails before a request is issued. The returned value is what a
      //    programmatic caller feeds to a browser driver as a base address.
      expect(
        () => new URL(started.url),
        `startServer reported an unparseable url: ${started.url}`,
      ).not.toThrow();
      const parsed = new URL(started.url);
      expect(parsed.port).toBe(String(started.port));
      expect(parsed.hostname).toBe('[::1]');

      // 2. The first request. Against the unmodified code this is where the process died.
      const first = await get(started.port, HARNESS_PATH, IPV6_LOOPBACK);
      expect(first.status).toBe(200);

      // 3. THE SECOND REQUEST IS THE POINT OF THE CASE, and one request would not
      //    discharge it: a listener that answers once and then dies is indistinguishable
      //    from a healthy one until something asks it a second question. This is the same
      //    idiom the missing-path case above uses to tell a refusal from a dead process.
      const second = await get(started.port, HARNESS_PATH, IPV6_LOOPBACK);
      expect(second.status, 'The server stopped answering after the first request.').toBe(200);
    } finally {
      // 4. In a `finally`, so a failing assertion leaves no listener holding a port.
      await started.close();
    }
  });
});

/** A name that resolves nowhere and is not this listener, whatever port it carries. */
const FOREIGN_HOST = 'widget-rebind.example.com';

/**
 * One request written onto the socket verbatim, so the protocol version and the header
 * set are exactly what the case wrote.
 *
 * `http.request` WILL NOT SEND A REQUEST WITH NO `Host` HEADER. It synthesises one from
 * the connection options unless `setHost: false` is passed, and on HTTP/1.1 Node's own
 * parser then rejects the header's absence before any listener runs. Neither of those
 * is the thing under test, so the absent-header case writes the bytes itself.
 *
 * @param {number} port
 * @param {string} requestText
 * @returns {Promise<{status: number, body: string}>}
 */
function raw(port, requestText) {
  return new Promise((resolvePromise, rejectPromise) => {
    const socket = connect(port, '127.0.0.1', () => socket.write(requestText));
    let seen = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      seen += chunk;
    });
    socket.on('error', rejectPromise);
    socket.on('end', () => {
      const [head, ...rest] = seen.split('\r\n\r\n');
      resolvePromise({
        status: Number(head.split('\r\n')[0].split(' ')[1]),
        body: rest.join('\r\n\r\n'),
      });
    });
  });
}

describe('the listener answers only requests addressed to the origin it bound', () => {
  // WHAT WAS OBSERVED AGAINST THE UNMODIFIED CODE, on 2026-08-14 (review finding WR-06).
  // A listener bound to `127.0.0.1` was handed `Host: widget-rebind.example.com:<port>`
  // and answered `200` — with the generated harness page for `/harness.html`, and with
  // the widget module's own source for `/widget/index.js`. There was no `Host` check, no
  // `Origin` check and no `Sec-Fetch-Site` check anywhere in the request listener.
  //
  // WHY THE ABSENT `Access-Control-Allow-Origin` HEADER DOES NOT ALREADY COVER THIS. It
  // covers a genuinely cross-origin `fetch`, which cannot read a response it is not
  // granted. It does not cover the vector: a hostname that resolves to loopback after a
  // short time-to-live is SAME-ORIGIN with the listener by definition, so the
  // same-origin policy grants the read rather than withholding it. `assertBindIsPermitted`
  // argued from the bind, and the bind bounds who can connect directly — every
  // connection in this attack is direct and local, which is exactly why the bind sees
  // nothing to refuse.
  //
  // THE PORT IS NOT THE ANSWER EITHER, and the docstring in src/server.js now says so
  // in as many words: `port: 0` and a one-run lifetime are mitigations, and a mitigation
  // that is described as a bound is a bound nobody will check.

  it('refuses a request whose Host names something other than the bound authority', async () => {
    const started = await startServer({ port: 0 });
    try {
      // The connection is to the loopback address, as an attacker's would be. Only the
      // claimed name differs — that is the whole of the vector, and standing up a real
      // rebinding resolver would exercise DNS rather than this listener.
      const refused = await get(started.port, HARNESS_PATH, '127.0.0.1', {
        host: `${FOREIGN_HOST}:${started.port}`,
      });

      expect(refused.status, 'a foreign Host was served the harness page').toBe(403);
      expect(refused.body).toContain('answers only requests addressed to its own loopback');

      // THE REFUSAL MUST NOT TEACH AROUND ITSELF. The port is the one part of this
      // listener an attacker has to guess, and a body that named the accepted authority
      // would hand it over in the refusal.
      expect(
        refused.body,
        'the refusal names the authority it would have accepted, which tells a caller ' +
          'that guessed wrong exactly what to send instead',
      ).not.toContain(String(started.port));

      // ANTI-VACUITY: the listener is refusing this request rather than refusing
      // everything. Without this the case passes against a server that is simply broken.
      const served = await get(started.port, HARNESS_PATH);
      expect(served.status, 'the listener refused its own bound authority too').toBe(200);
    } finally {
      await started.close();
    }
  });

  it.each([...LOOPBACK_HOSTS])(
    'serves the bound authority and localhost when bound to %s',
    async (host, ctx) => {
      let started;
      try {
        started = await startServer({ port: 0, host });
      } catch (error) {
        if (NO_IPV6_CODES.has(error?.code)) {
          ctx.skip(
            true,
            `this machine cannot bind ${host} (${error.code}), so NOTHING WAS VERIFIED by ` +
              'this case. It is a skip, not a pass.',
          );
        }
        throw error;
      }

      try {
        // 1. The authority the reported URL carries — which is what a browser driven
        //    against this server will send, so refusing it would break every run. The
        //    IPv6 literal reaches this bracketed, through the same helper the reported
        //    URL uses, which is the drift this case exists to catch.
        const authority = new URL(started.url).host;
        const asAddressed = await get(started.port, HARNESS_PATH, host, { host: authority });
        expect(
          asAddressed.status,
          `the listener refused its own reported authority ${authority}`,
        ).toBe(200);

        // 2. `localhost` at the bound port. It is the name the suite's own traffic may
        //    carry, and a containment check that refused it would be a broken run
        //    wearing a green unit test.
        const asLocalhost = await get(started.port, HARNESS_PATH, host, {
          host: `localhost:${started.port}`,
        });
        expect(asLocalhost.status, 'the listener refused localhost at its own port').toBe(200);

        // 3. ANTI-VACUITY, on every address rather than only on the IPv4 one. Without it
        //    an accept-everything listener passes 1 and 2 for all three bind addresses.
        const refused = await get(started.port, HARNESS_PATH, host, {
          host: `${FOREIGN_HOST}:${started.port}`,
        });
        expect(refused.status, `a foreign Host was served when bound to ${host}`).toBe(403);
      } finally {
        await started.close();
      }
    },
  );

  it('refuses a request that carries no Host header at all', async () => {
    const started = await startServer({ port: 0 });
    try {
      // HTTP/1.0, BECAUSE THAT IS THE ONLY VERSION IN WHICH THE ABSENCE REACHES THIS
      // PACKAGE'S CODE, and the distinction was measured rather than assumed. `Host` is
      // mandatory in HTTP/1.1 and Node's parser answers 400 to a request without one
      // before the listener runs — so an HTTP/1.1 case would go green while proving
      // nothing about the branch in src/server.js. In HTTP/1.0 the header is optional,
      // the request reaches the listener with `headers.host` undefined, and the refusal
      // below is this package's own.
      const absent = await raw(started.port, 'GET /harness.html HTTP/1.0\r\n\r\n');
      expect(absent.status, 'a request with no Host header was served').toBe(403);
      expect(absent.body).toContain('answers only requests addressed to its own loopback');

      // The HTTP/1.1 half, recorded rather than relied on: it is refused too, by the
      // runtime rather than by this package, and a later reader is entitled to know
      // which mechanism answers which version.
      const eleven = await raw(
        started.port,
        'GET /harness.html HTTP/1.1\r\nConnection: close\r\n\r\n',
      );
      expect(eleven.status, "Node's parser no longer rejects HTTP/1.1 without a Host").toBe(400);

      // A foreign Host on HTTP/1.0 too, so the version is not itself a way through.
      const foreign = await raw(
        started.port,
        `GET /harness.html HTTP/1.0\r\nHost: ${FOREIGN_HOST}\r\n\r\n`,
      );
      expect(foreign.status, 'a foreign Host on HTTP/1.0 was served').toBe(403);
    } finally {
      await started.close();
    }
  });
});

/**
 * Text taken from the tail of the instrumentation source — after the widget-URL marker.
 * Its occurrence count is what detects the splice directly: the following-text pattern
 * duplicates everything after the match, so this appears twice where it should appear
 * once.
 */
const TAIL_SENTINEL = 'window.__webnubs = harness;';

/** The two markers `renderHarnessPage` substitutes into the instrumentation source. */
const WIDGET_URL_MARKER = '__WEBNUBS_WIDGET_URL__';
const BINDING_MARKER = '__WEBNUBS_DEFINE_BINDING__';

/**
 * How many times `needle` occurs in `haystack`.
 *
 * By splitting rather than by regular expression, so the count is of occurrences and
 * not of lines — and so the counter itself has no pattern-interpretation surface, which
 * would be an unfortunate thing for this particular control to have.
 *
 * @param {string} haystack
 * @param {string} needle
 * @returns {number}
 */
function occurrencesOf(haystack, needle) {
  return haystack.split(needle).length - 1;
}

describe('a widget-chosen file name cannot switch off the harness instrumentation', () => {
  // WHAT WAS OBSERVED AGAINST THE UNMODIFIED CODE, on 2026-08-14 (review finding WR-02).
  // `renderHarnessPage` substituted its markers with `String.prototype.replace` and a
  // replacement *string*, and `replace` interprets `$&`, `$\``, `$'` and `$1` in a
  // replacement string as substitution patterns. The widget URL is `/widget/` plus a
  // relative path inside the widget distribution — bytes the ARTEFACT UNDER TEST chooses,
  // not the harness. Rendering with `/widget/build$'.js` produced the widget-URL line
  //
  //     widgetUrl: "/widget/build,
  //
  // and the tail sentinel below occurred TWICE instead of once: everything following the
  // match had been spliced into the string literal. `/widget/build$&.js` left the marker
  // token itself in the output, and ``/widget/build$`.js`` grew the page from 46,233 to
  // 49,259 bytes.
  //
  // WHY IT MATTERS AND WHY IT IS A WARNING RATHER THAN A BLOCKER. The blocking classic
  // script becomes a syntax error, so `window.__webnubs` never exists; `recorderIsArmed`
  // then takes its not-armed branch, every registration assertion degrades to `cantTell`,
  // and the shadow-root assertion loses its mount point. NO `pass` IS BOUGHT — but §7.1's
  // tier-2 row promises a verdict, this is a widget-controlled route to "the suite sees
  // nothing", and nothing in the output says the harness page failed to parse.

  /** @type {{imports: object, integrity: object}} */ let substrate;

  beforeAll(() => {
    // Resolved once. It walks the installed substrate and hashes every file in it, which
    // is not something to do four times for four one-line inputs.
    substrate = resolveSubstrate();
  });

  const render = (widgetUrl) =>
    renderHarnessPage({
      imports: substrate.imports,
      integrity: substrate.integrity,
      widgetUrl,
    });

  it('embeds a widget URL carrying any replacement pattern verbatim', () => {
    // ALL FOUR PATTERNS, not only the one the review demonstrated. `$1` is inert against
    // a string search pattern today, because a string pattern has no capture groups —
    // it is here so that it stays inert.
    const adversarial = [
      '/widget/build$&.js', // the whole match
      '/widget/build$`.js', // everything preceding the match
      "/widget/build$'.js", // everything following the match
      '/widget/build$1.js', // a numbered capture group
    ];

    for (const widgetUrl of adversarial) {
      const page = render(widgetUrl);
      const because = `widget URL under test: ${widgetUrl}`;

      // 1. The value survives verbatim, as the JSON string literal of exactly the input.
      expect(page, because).toContain(JSON.stringify(widgetUrl));

      // 2. Nothing of the instrumentation was duplicated. This is the assertion that
      //    catches the following-text pattern, which is the one that splices.
      expect(occurrencesOf(page, TAIL_SENTINEL), because).toBe(1);

      // 3. The substitutions happened at all. This is what catches the whole-match
      //    pattern, which re-inserts the marker token it was supposed to replace.
      expect(page, because).not.toContain(WIDGET_URL_MARKER);
      expect(page, because).not.toContain(BINDING_MARKER);
      expect(page, because).toContain(JSON.stringify(DEFINE_BINDING_NAME));
    }
  });

  it('renders an ordinary widget URL unchanged', () => {
    // The adjacency control, and it is what keeps the fix from being a blunt instrument:
    // a renderer that escaped or stripped dollar signs would pass the case above and fail
    // here the moment a real distribution shipped a file with one in its name.
    const widgetUrl = '/widget/index.js';
    const page = render(widgetUrl);

    expect(page).toContain(`widgetUrl: ${JSON.stringify(widgetUrl)},`);
    expect(occurrencesOf(page, TAIL_SENTINEL)).toBe(1);
    expect(page).not.toContain(WIDGET_URL_MARKER);
    expect(page).not.toContain(BINDING_MARKER);
    expect(page).toContain(JSON.stringify(DEFINE_BINDING_NAME));
  });
});
