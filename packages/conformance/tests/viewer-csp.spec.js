// The viewer's integrity claim, under a real content-security-policy, in three engines.
//
// ── WHAT THIS ADDS TO `blob-csp.spec.js`, WHICH IS NOT THE SAME CLAIM ──
//
// That file establishes a property of the ENGINE: a policy whose `script-src` omits the
// blob scheme makes `import(blobUrl)` reject rather than fail quietly. This file
// establishes a property of the VIEWER built on top of it — that the rejection is
// noticed, that it is reported exactly once however many widgets are on the page, that
// the diagnostic names the directive somebody has to change and the point at which the
// guarantee is enforced, and that no widget byte is fetched afterwards.
//
// The distinction matters because `INTEGRITY-011` forbids naming an absence behaviour
// that turns out to be silent, and `packages/viewer/README.md` names one. Until this
// spec, the viewer's half of that sentence was INFERRED from the platform's half. It is
// now watched happening.
//
// ── THE VIEWER IS SERVED, NEVER IMPORTED (CONF-01) ──
//
// `.dependency-cruiser.cjs` forbids this package importing `packages/viewer`, and the
// prohibition is the reason the suite is worth anything: a suite that imported the
// reference implementation could not fail a reference implementation that was wrong, and
// every test would still be green. The studio's demonstration application already
// establishes the alternative — `playwright.config.js` NAMES a path and SERVES what is
// there — and this file follows it. Reading bytes off disk and handing them to a browser
// is not an import edge, and nothing under `packages/conformance/` acquires one here.
//
// ── ROUTE-INJECTED RATHER THAN ADDED TO THE SERVER ──
//
// `blob-csp.spec.js` sets out the argument in full: the shared server's policy is
// asserted character for character by `studio-csp.spec.js`, and a second policied route
// beside it would put a Phase-4 concern into a file every conformance consumer runs and
// make an edit to one policy read like an edit to both. `page.route` fulfils in the
// driver, so the header under test sits a few lines from the assertion that depends on
// it, and the two policies below differ by exactly one token.
//
// `'unsafe-inline'` IS IN BOTH POLICIES AND WEAKENS NOTHING UNDER TEST. The page's own
// driver and its import map are inline; without the token they would be refused and the
// page would report nothing at all, which is a different observation from the one being
// made. `'self'` is in both because the viewer's own modules are served from this origin.
// The ONLY difference between the two policies is `blob:`, and the second test is what
// proves that difference is the cause rather than a coincidence.
//
// NO IN-PAGE POLLING HELPER, for the reason `studio-csp.spec.js` gives at length:
// `page.waitForFunction` evaluates a string of script inside the page on a timer, and
// under a restrictive policy the driver's own evaluation can become the thing the policy
// refuses. `expect.poll` waits from the Node side. A `page.evaluate` is fine.
//
// THE PAGE IS ON LOOPBACK, WHICH IS A SECURE CONTEXT. `crypto.subtle` exists there and
// the viewer's origin resolver admits the `127.0.0.0/8` block over a plain scheme for
// exactly that reason. Without it this spec would be measuring the absence of the digest
// primitive rather than the absence of the blob scheme.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The viewer's source tree and the published protocol types.
 *
 * NAMED, NOT IMPORTED. These two constants are the only place in this package that
 * mentions the implementation tier, and they hold PATHS rather than modules —
 * `playwright.config.js` names `apps/studio-harness/dist` the same way and for the same
 * reason.
 */
const VIEWER_SRC = resolve(HERE, '../../viewer/src');
const PROTOCOL_TYPES_STATE = resolve(HERE, '../../protocol-types/dist/state.js');
const PROTOCOL_TYPES_TOKENS = resolve(HERE, '../../protocol-types/dist/tokens.js');

/** Where the fixture and everything it loads are fulfilled. */
const ROOT_PATH = '/viewer-csp/page.html';
const SRC_PREFIX = '/viewer-csp/src/';
const WIDGET_PATH = '/viewer-csp/widget/index.js';
const STATE_PATH = '/viewer-csp/vendor/protocol-types-state.js';
const TOKENS_PATH = '/viewer-csp/vendor/protocol-types-tokens.js';

/**
 * The same bytes at a second address, for the driver's own direct observation.
 *
 * TWO ADDRESSES FOR ONE MODULE, AND THE SEPARATION IS THE WHOLE REASON. The driver calls
 * `importVerifiedModule` by hand so that "the verified import rejects" is watched rather
 * than inferred from the probe's answer — and that call FETCHES. Sharing one address with
 * the boot path would make the request log unable to answer the other question this file
 * asks, which is whether the boot path fetched a widget after the probe told it not to.
 * The bytes are identical, so the two are one module reached two ways.
 */
const VERIFY_PATH = '/viewer-csp/verify/index.js';

/**
 * The two policies, differing by one token.
 *
 * Written out in full rather than derived from one another, so a reader comparing them
 * compares the strings the engine received rather than an expression that produces them.
 */
const WITHOUT_BLOB = "script-src 'self' 'unsafe-inline'; object-src 'none'";
const WITH_BLOB = "script-src 'self' 'unsafe-inline' blob:; object-src 'none'";

/**
 * The positive control's policy with a strict style policy added: `style-src 'self'` and
 * no `'unsafe-inline'`. The viewer must mount and style its chrome under it, because its
 * stylesheet is a constructed sheet adopted into its own shadow root, which a content
 * security policy does not govern.
 */
const WITH_BLOB_STRICT_STYLE =
  "script-src 'self' 'unsafe-inline' blob:; style-src 'self'; object-src 'none'";

/**
 * A widget module in the shape the viewer's registration cache requires: a suggested tag
 * name and an element class (`MODULE-011`).
 *
 * A HAND-WRITTEN VANILLA ELEMENT, IMPORTING NOTHING. That is the thesis of the project
 * stated as a fixture — a widget with no knowledge of this toolchain — and it is also
 * what keeps this spec's page free of any second module graph whose failure could be
 * mistaken for the policy's.
 */
const WIDGET_SOURCE = `
export const suggestedTagName = 'vendor-cspfixture';
export class WidgetClass extends HTMLElement {
  connectedCallback() {
    this.dataset.upgraded = 'yes';
  }
}
`;

/** The pin an install record would carry: algorithm, hyphen, lowercase hex. */
const WIDGET_INTEGRITY = `sha256-${createHash('sha256').update(WIDGET_SOURCE, 'utf8').digest('hex')}`;

/**
 * Every file the viewer's source tree contains, as a path relative to it.
 *
 * Walked rather than listed, so a module a later plan adds is served without anyone
 * editing this file — the same directory-convention reasoning the viewer's own browser
 * project uses for its membership.
 *
 * @param {string} directory
 * @param {string} [prefix]
 * @returns {string[]}
 */
function filesUnder(directory, prefix = '') {
  const found = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      found.push(...filesUnder(full, `${prefix}${entry}/`));
      continue;
    }
    found.push(`${prefix}${entry}`);
  }
  return found;
}

const VIEWER_FILES = new Map(
  filesUnder(VIEWER_SRC).map((relative) => [
    relative,
    readFileSync(join(VIEWER_SRC, relative.split('/').join(sep)), 'utf8'),
  ]),
);

/**
 * The fixture page.
 *
 * ── THE IMPORT MAP ENTRY IS IN TOP-LEVEL `imports`, DELIBERATELY ──
 *
 * A spike established that a `scopes`-only entry is INVISIBLE to a module
 * imported from a blob URL, because a blob URL has an opaque path that no scope prefix
 * can match. Nothing on this page needs the bare specifier from inside a blob today —
 * the widget imports nothing — but writing the entry in the only position that works for
 * both cases costs nothing and removes a trap for whoever adds a widget that does.
 *
 * The driver records `started` before it does anything that can be refused, so "the
 * import rejected" can be told apart from "the driver never ran". They are the same
 * absence of a result and only one of them is evidence.
 *
 * @param {string} integrity
 * @returns {string}
 */
const fixture = (integrity) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>viewer csp fixture</title>
<script type="importmap">
{"imports":{"@webnubs/protocol-types/state":"${STATE_PATH}","@webnubs/protocol-types/tokens":"${TOKENS_PATH}"}}
</script>
</head>
<body>
<div id="viewer"></div>
<script type="module">
const violations = [];
document.addEventListener('securitypolicyviolation', (event) => {
  violations.push({ directive: event.effectiveDirective, blockedURI: event.blockedURI });
});

globalThis.__viewerCsp = { started: false };

// The viewer renders everything inside its own shadow root, in the one element it adds.
const stackRoot = () =>
  document.querySelector('#viewer > [data-webnubs-viewer]')?.shadowRoot ?? null;

(async () => {
  const { createViewer } = await import('${SRC_PREFIX}index.js');
  const { importVerifiedModule } = await import('${SRC_PREFIX}integrity.js');

  globalThis.__viewerCsp = { started: true };

  const diagnostics = [];

  // A minimal adapter, present rather than omitted. A viewer built without one is a
  // STANDALONE PREVIEW and says so with a diagnostic of its own — correct behaviour, and
  // it would make "exactly one diagnostic" below a claim about two different conditions.
  // A deployment under a real policy has an adapter, so the fixture has one.
  const store = new Map();
  const adapter = {
    capacityBytes: 4096,
    capacityProvenance: 'fixture-declared',
    connected: true,
    async readState(scope) {
      const key = scope.contentInstanceId + '::' + scope.widgetId;
      return store.has(key)
        ? { ok: true, found: true, value: store.get(key) }
        : { ok: true, found: false };
    },
    async writeState(scope, value) {
      store.set(scope.contentInstanceId + '::' + scope.widgetId, value);
      return { ok: true };
    },
    recordEvent() {},
  };

  const viewer = createViewer({
    origins: { primary: new URL('/viewer-csp/widget/', location.href).href },
    adapter,
    root: document.getElementById('viewer'),
    content: {
      schemaVersion: 1,
      contentInstanceId: 'csp-fixture',
      widgets: [
        {
          widgetId: 'w0',
          module: { origin: 'primary', path: './index.js', integrity: ${JSON.stringify(integrity)} },
          config: {},
          configVersion: 1,
        },
      ],
    },
    logger: { error: (...args) => diagnostics.push(args.map(String).join(' ')) },
  });

  const stats = await viewer.boot();

  // The verified import, called DIRECTLY as well as through the boot path. The probe
  // answers whether the mechanism exists; this is the mechanism itself, so that "the
  // verified import rejects" is observed rather than inferred from the probe's answer.
  let verified;
  try {
    const namespace = await importVerifiedModule(
      new URL('${VERIFY_PATH}', location.href).href,
      ${JSON.stringify(integrity)},
    );
    verified = { imported: true, tagName: namespace.suggestedTagName ?? null };
  } catch (error) {
    verified = {
      imported: false,
      name: String(error && error.name),
      code: String(error && error.code),
    };
  }

  // A violation event can arrive after the promise settles, so the collected list is
  // only evidence once the engine has had a turn. Without this the list would be read as
  // "no violation" in a race it sometimes loses.
  await new Promise((settle) => setTimeout(settle, 200));

  globalThis.__viewerCsp = {
    started: true,
    done: true,
    diagnostics,
    verified,
    violations,
    blobImport: stats.blobImport,
    mounted: stats.mounted,
    upgraded: stackRoot()?.querySelectorAll('[data-upgraded]').length ?? 0,
    stackDisplay: stackRoot() ? getComputedStyle(stackRoot().querySelector('.wn-stack')).display : null,
  };
})().catch((error) => {
  globalThis.__viewerCsp = { started: true, done: true, driverFailed: String(error) };
});
</script>
</body>
</html>
`;

/**
 * Serve the fixture, the viewer, the protocol types and the widget under one policy, and
 * return what the page recorded alongside every module request the page made.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} policy
 */
async function loadUnderPolicy(page, policy) {
  /** @type {string[]} */
  const requested = [];

  await page.route('**/viewer-csp/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    requested.push(path);

    if (path === ROOT_PATH) {
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'content-security-policy': policy,
        },
        body: fixture(WIDGET_INTEGRITY),
      });
      return;
    }

    if (path === WIDGET_PATH || path === VERIFY_PATH) {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/javascript; charset=utf-8' },
        body: WIDGET_SOURCE,
      });
      return;
    }

    if (path === STATE_PATH || path === TOKENS_PATH) {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/javascript; charset=utf-8' },
        body: readFileSync(
          path === STATE_PATH ? PROTOCOL_TYPES_STATE : PROTOCOL_TYPES_TOKENS,
          'utf8',
        ),
      });
      return;
    }

    if (path.startsWith(SRC_PREFIX)) {
      const relative = path.slice(SRC_PREFIX.length);
      const body = VIEWER_FILES.get(relative);
      if (body === undefined) {
        await route.fulfill({ status: 404, body: '' });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': relative.endsWith('.json')
            ? 'application/json; charset=utf-8'
            : 'text/javascript; charset=utf-8',
        },
        body,
      });
      return;
    }

    await route.fulfill({ status: 404, body: '' });
  });

  const response = await page.goto(ROOT_PATH);

  // THE POLICY THE ENGINE ACTUALLY RECEIVED, ON THE NAVIGATION RESPONSE, BY EQUALITY.
  // A substring assertion passes against a policy that had gained `blob:`, which is the
  // single edit that makes every result in this file meaningless.
  expect(response, 'the navigation to the fixture produced no response').not.toBeNull();
  expect(
    response.headers()['content-security-policy'],
    'the fixture was served under a different policy from the one this test asserts about',
  ).toBe(policy);

  await expect
    .poll(() => page.evaluate(() => globalThis.__viewerCsp?.done ?? false), {
      message:
        'the fixture never finished. Under a policy carrying `self` and `unsafe-inline` ' +
        'the driver must run, so this is the harness failing rather than the import ' +
        'being refused — and an assertion about a refusal that was never attempted ' +
        'would be measuring nothing.',
    })
    .toBe(true);

  const recorded = await page.evaluate(() => globalThis.__viewerCsp);
  expect(recorded.driverFailed, 'the fixture driver threw').toBeUndefined();
  return { recorded, requested };
}

test.describe('the viewer under a content-security-policy', () => {
  test('reports a policy without blob: once, and fetches no widget', async ({ page }) => {
    const { recorded, requested } = await loadUnderPolicy(page, WITHOUT_BLOB);

    // ── ANTI-VACUITY FIRST. The page ran, the viewer source loaded, and the boot was
    // actually attempted. Every claim below is a claim about what did NOT happen, and a
    // page that failed to load satisfies all of them. ──
    expect(recorded.started).toBe(true);
    expect(requested.some((path) => path.endsWith('/src/index.js'))).toBe(true);

    // ── 1. THE VERIFIED IMPORT REJECTS RATHER THAN FAILING SILENTLY. ──
    expect(
      recorded.verified.imported,
      'the verified import did not reject under a policy whose script-src omits blob:. ' +
        'The viewer README names that rejection as the absence behaviour of its integrity ' +
        'claim, and INTEGRITY-011 forbids naming an absence behaviour that turns out to ' +
        'be silent.',
    ).toBe(false);
    expect(recorded.verified.code).toBe('import-failed');

    // And the engine attributed the refusal to the script policy. Without this, any
    // rejection at all would satisfy the assertion above — a malformed module would too.
    expect(
      recorded.violations.map((entry) => entry.directive),
      'the import rejected but the engine reported no script-src violation, so the ' +
        'rejection is not attributable to the policy',
    ).toContainEqual(expect.stringContaining('script-src'));

    // ── 2. THE BOOT PROBE REPORTED IT EXACTLY ONCE. ──
    expect(recorded.blobImport).toBe(false);
    expect(
      recorded.diagnostics,
      'the viewer emitted a number of diagnostics other than one. The probe exists so a ' +
        'restricted deployment produces one report naming the cause instead of N ' +
        'identical per-widget failures somebody has to infer it from.',
    ).toHaveLength(1);

    // ── 3. THE DIAGNOSTIC NAMES THE POLICY AND THE ENFORCEMENT POINT. ──
    const [diagnostic] = recorded.diagnostics;
    expect(diagnostic).toContain('script-src');
    expect(diagnostic).toContain('blob');
    expect(diagnostic).toContain('INTEGRITY-011');
    expect(diagnostic).toMatch(/secure context/i);

    // ── AND NOTHING WAS FETCHED. The probe stops before pulling bytes it has already
    // established it cannot verify. ──
    expect(recorded.mounted).toBe(0);
    expect(recorded.upgraded).toBe(0);
    expect(
      requested.filter((path) => path === WIDGET_PATH),
      'a widget module was fetched after the probe had reported that no verified import ' +
        'is possible on this page',
    ).toEqual([]);

    // ANTI-VACUITY FOR THE LINE ABOVE. The driver's own direct call DID fetch, from the
    // second address, so an empty log there would mean the page never reached the
    // network at all rather than that the boot path declined to.
    expect(requested).toContain(VERIFY_PATH);
  });

  test('mounts and styles the viewer under a strict style policy', async ({ page }) => {
    const { recorded } = await loadUnderPolicy(page, WITH_BLOB_STRICT_STYLE);

    expect(recorded.started).toBe(true);
    expect(recorded.mounted).toBe(1);
    expect(recorded.upgraded).toBe(1);
    expect(
      recorded.violations.filter((entry) => entry.directive.startsWith('style-src')),
      'the viewer inserted a style the policy refused. Its chrome must arrive as a ' +
        'constructed sheet adopted into its own shadow root, which style-src does not govern.',
    ).toEqual([]);
    // AND THE CHROME APPLIED. An absent violation is also what a viewer that styled
    // nothing at all would produce.
    expect(recorded.stackDisplay).toBe('flex');
  });

  test('mounts the widget under the same policy plus blob:', async ({ page }) => {
    // THE POSITIVE CONTROL, AND THE TEST ABOVE IS WORTH LITTLE WITHOUT IT. A viewer that
    // could never mount anything — a broken fixture, a 404 on the source tree, a digest
    // that never matched — produces exactly the observations asserted above. This page
    // differs by one token in one header.
    const { recorded, requested } = await loadUnderPolicy(page, WITH_BLOB);

    expect(recorded.started).toBe(true);
    expect(recorded.blobImport).toBe(true);

    // The verified import delivered a VALUE, so the module evaluated rather than merely
    // resolving.
    expect(
      recorded.verified.imported,
      'the verified import was refused even with blob: present, so the refusal asserted ' +
        'by the previous test cannot be attributed to the missing token',
    ).toBe(true);
    expect(recorded.verified.tagName).toBe('vendor-cspfixture');

    // The widget was fetched, registered, and upgraded in the document.
    expect(requested).toContain(WIDGET_PATH);
    expect(recorded.mounted).toBe(1);
    expect(recorded.upgraded).toBe(1);

    // No diagnostic, and nothing refused on the way. Compared as whole arrays so a
    // failure names what happened instead of a count.
    expect(recorded.diagnostics).toEqual([]);
    expect(recorded.violations).toEqual([]);
  });
});
