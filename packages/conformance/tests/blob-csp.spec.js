// A policy without `blob:` must make `import(blobUrl)` REJECT. In three engines, from a
// real response header. This is the authoritative half of Wave-0 assertion A3.
//
// WHY THE CLAIM MATTERS MORE THAN IT LOOKS. Decision D-13 imports widget bytes out of a
// `Blob` after verifying their hash, instead of importing the pinned URL a second time
// and hoping the second fetch returns what the first one did. The argument for D-13 over
// tier-2 import-map integrity is not that it is stronger in the happy case — it is that
// its ABSENCE BEHAVIOUR IS OBSERVABLE. `INTEGRITY-005` records the opposite property for
// import-map integrity: a browser without support ignores the `integrity` key silently
// and loads the module anyway, so "the deployment that is not protected looks exactly
// like the deployment that is". `INTEGRITY-011` then requires that any stated guarantee
// name the behaviour when its mechanism is absent — and naming an absence behaviour that
// turns out to be silent would be worse than naming none at all.
//
// So this file is not checking that a browser enforces CSP. It is checking that D-13's
// failure is LOUD, because a whole clause of the specification and the viewer's boot
// probe are about to be written on the assumption that it is.
//
// THIS SPEC IMPORTS NOTHING FROM THE REFERENCE IMPLEMENTATION, WHICH IS CONF-01 AND IS
// ENFORCED BY `.dependency-cruiser.cjs` RATHER THAN BY THIS COMMENT. It does not need to:
// the page under test contains no WebNubs code whatsoever. It is a fixture asserting a
// property of the ENGINE, which is exactly the kind of claim a conformance suite is for,
// and a suite that imported the viewer could not fail a viewer that was wrong.
//
// THE FIXTURE IS ROUTE-INJECTED RATHER THAN SERVED. `packages/conformance/src/server.js`
// attaches its policy to the studio application route, and that policy is asserted
// character for character by `studio-csp.spec.js`. Adding a second policied route to the
// server for this one fixture would put a Phase-4 concern into a file every conformance
// consumer runs, and would make the two policies neighbours in a file where an edit to
// one reads like an edit to both. `page.route` fulfils the request in the driver, so the
// header under test is written three lines from the assertion that depends on it, and the
// two policies below differ by exactly one token — which is the comparison this whole
// file exists to make.
//
// `'unsafe-inline'` IS IN BOTH POLICIES AND IS NOT A WEAKENING OF THE TEST. The fixture's
// own driver is an inline module; without it the driver would be refused and the page
// would report nothing, which is a different observation from the one being made. The
// ONLY difference between the refusing policy and the permitting one is `blob:`, and the
// second test is what proves that difference is the cause.
//
// NO IN-PAGE POLLING HELPER, for the reason `studio-csp.spec.js` sets out at length:
// `page.waitForFunction` evaluates a string of script inside the page on a timer, and
// under a restrictive policy the driver's own evaluation can become the thing the policy
// refuses. `expect.poll` waits from the Node side. A `page.evaluate` is fine — Playwright's
// evaluation channel is not `eval` on the page's own `script-src`.

import { expect, test } from '@playwright/test';

/** The path the fixture is fulfilled at. Nothing on the server answers it. */
const FIXTURE_PATH = '/blob-csp-fixture.html';

/**
 * The two policies, differing by one token.
 *
 * Written out in full rather than derived from each other by concatenation, so a reader
 * comparing them is comparing the strings the engine received rather than an expression
 * that produces them.
 */
const WITHOUT_BLOB = "script-src 'unsafe-inline'; object-src 'none'";
const WITH_BLOB = "script-src 'unsafe-inline' blob:; object-src 'none'";

/**
 * The fixture. It constructs a module out of a `Blob`, imports it by object URL, and
 * records what happened on the window for the driver to read back.
 *
 * `MARK` is exported by the blob module and read after import, so a success is a success
 * at delivering a VALUE rather than merely at not throwing. `attempted` is written before
 * the import so that "rejected" can be distinguished from "the driver never ran" — the
 * two are the same absence of a result and only one of them is evidence.
 *
 * `import(url)` takes a variable, so nothing in any toolchain can rewrite it into a
 * static edge and turn this into a test of a bundler.
 */
const FIXTURE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>blob csp fixture</title></head>
<body>
<script type="module">
const violations = [];
document.addEventListener('securitypolicyviolation', (event) => {
  violations.push({ directive: event.effectiveDirective, blockedURI: event.blockedURI });
});

globalThis.__blobCsp = { attempted: false };

(async () => {
  const url = URL.createObjectURL(
    new Blob(['export const MARK = "blob-module-executed";'], { type: 'text/javascript' }),
  );
  globalThis.__blobCsp = { attempted: true };
  let outcome;
  try {
    const namespace = await import(url);
    outcome = { imported: true, mark: namespace.MARK ?? null };
  } catch (error) {
    outcome = {
      imported: false,
      name: String(error && error.name),
      message: String(error && error.message),
    };
  }
  // A violation event can arrive after the import promise settles, so the collected list
  // is only evidence once the engine has had a turn. Without this the list would be read
  // as "no violation" in a race it sometimes loses.
  await new Promise((resolve) => setTimeout(resolve, 200));
  URL.revokeObjectURL(url);
  globalThis.__blobCsp = { attempted: true, done: true, outcome, violations };
})();
</script>
</body>
</html>
`;

/**
 * Serve the fixture under one policy, navigate to it, and return the navigation response
 * alongside what the page recorded.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} policy
 */
async function loadUnderPolicy(page, policy) {
  await page.route(`**${FIXTURE_PATH}`, (route) =>
    route.fulfill({
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': policy,
      },
      body: FIXTURE,
    }),
  );

  const response = await page.goto(FIXTURE_PATH);

  // THE POLICY THE ENGINE ACTUALLY RECEIVED, ON THE NAVIGATION RESPONSE, BY EQUALITY.
  // A substring assertion would pass against a policy that had gained `blob:`, which is
  // the single edit that makes every result in this file meaningless.
  expect(response, 'the navigation to the fixture produced no response').not.toBeNull();
  expect(
    response.headers()['content-security-policy'],
    'the fixture was served under a different policy from the one this test asserts about',
  ).toBe(policy);

  await expect
    .poll(() => page.evaluate(() => globalThis.__blobCsp?.done ?? false), {
      message:
        "the fixture's inline module never finished. Under a policy carrying " +
        "'unsafe-inline' it must run, so this is the driver failing rather than the " +
        'import being refused — and an assertion about a refusal that was never attempted ' +
        'would be measuring nothing.',
    })
    .toBe(true);

  return page.evaluate(() => globalThis.__blobCsp);
}

test.describe('a dynamic blob import under a content-security-policy', () => {
  test('rejects, observably, when script-src omits blob:', async ({ page }) => {
    const recorded = await loadUnderPolicy(page, WITHOUT_BLOB);

    // ── ANTI-VACUITY FIRST. The import was actually tried. ──
    expect(recorded.attempted).toBe(true);

    // ── THE CLAIM. A3, and the property `INTEGRITY-011` is about. ──
    expect(
      recorded.outcome.imported,
      'A3 FAILED — a policy whose `script-src` omits `blob:` did not make the import ' +
        'reject. D-13 then has the same defect `INTEGRITY-005` records about import-map ' +
        'integrity: the unprotected deployment is indistinguishable from the protected ' +
        "one. The viewer's boot probe cannot work, and the specification may not name " +
        'this absence behaviour. Re-decide before writing either.',
    ).toBe(false);

    // Delivered to the caller as an ordinary rejected promise, which is what makes a
    // three-line boot probe possible at all.
    expect(recorded.outcome.name).toBe('TypeError');

    // And the engine attributed the refusal to the script policy. Without this, any
    // rejection at all would satisfy the assertion above — a malformed module would too.
    expect(
      recorded.violations.map((entry) => entry.directive),
      'the import rejected but the engine reported no script-src violation, so the ' +
        'rejection is not attributable to the policy',
    ).toContainEqual(expect.stringContaining('script-src'));
  });

  test('imports successfully under the same policy plus blob:', async ({ page }) => {
    // THE POSITIVE CONTROL, AND THE TEST ABOVE IS WORTH LITTLE WITHOUT IT. A fixture that
    // could never import anything — a malformed module, a `Blob` constructor that changed
    // behaviour, an engine that refused object URLs outright — produces a rejection and
    // satisfies every assertion above. This page differs by one token in one header.
    const recorded = await loadUnderPolicy(page, WITH_BLOB);

    expect(recorded.attempted).toBe(true);
    expect(
      recorded.outcome.imported,
      'the import was refused even with `blob:` present in script-src, so the refusal ' +
        'asserted by the previous test cannot be attributed to the missing token',
    ).toBe(true);

    // The VALUE crossed the boundary, so the module evaluated rather than merely resolved.
    expect(recorded.outcome.mark).toBe('blob-module-executed');

    // And nothing was refused on the way. Compared as a whole array so a failure names the
    // directive and the blocked address instead of a number.
    expect(recorded.violations).toEqual([]);
  });
});
