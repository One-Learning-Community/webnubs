// The whole editor lifecycle, under a real content-security policy, in three engines.
//
// WHAT THIS GATE IS FOR. Several of this project's load-bearing claims are claims
// about what a browser does NOT do: no `unsafe-eval` (SCHEMA-03, which is why two
// validators exist), no markup string ever formed from author content, no code
// resolved from an address that arrived with content. Every one of them has until now
// been checked by inspecting an import list or grepping a bundle, and neither is
// evidence — a grep finds `eval` in a comment and misses a call assembled at runtime,
// and an import list says nothing about a dependency's own behaviour. A policy says
// what the engine refused. That is the difference this file exists to make.
//
// NO IN-PAGE POLLING HELPER APPEARS IN THIS FILE, AND THAT IS A CORRECTNESS
// REQUIREMENT RATHER THAN A STYLE RULE. `page.waitForFunction` evaluates a string of
// script inside the page on a timer. Under a policy with no `'unsafe-eval'` the
// driver's own evaluation can be the thing the policy refuses — so the collector
// records a violation the application never caused, the run fails, and the obvious
// remedy is to loosen the policy. That remedy silently voids every assertion here.
// Locator auto-waiting and `expect.poll` do the waiting from the Node side, where no
// policy applies. A `page.evaluate` is fine and both tests use one: Playwright's
// evaluation channel is not `eval` on the page's own `script-src`, so it neither trips
// the policy nor is refused by it. It is the only way to read the collected array
// back, and the only way the second test can reach into the document to manufacture
// its refusal.
//
// THE COLLECTOR IS PROVED CAPABLE OF FIRING BY A CHECK THAT RUNS, AND THAT CHECK IS
// THE SECOND TEST IN THIS FILE. An empty violation list is the passing result of the
// first test, so `expect(violations).toEqual([])` is satisfied by two different
// worlds: the policy refused nothing, and the collector can never collect anything.
// The anti-vacuity assertions surrounding it cover the LIFECYCLE and the HEADER and
// say nothing about the COLLECTOR — `not.toBeNull()` proves only that `addInitScript`
// created an array, which it did. The capability was first established by hand on
// 2026-08-16, injecting an inline `<script>` into the served document and watching all
// three engines report `{directive: 'script-src-elem', blockedURI: 'inline'}`. That
// was real evidence, and it does not run. The second test is that same probe,
// committed, on every engine, in the same run as the assertion that depends on it.
//
// THE THREE REGRESSIONS THE SECOND TEST EXISTS TO CATCH, NAMED HERE SO IT IS NOT
// DELETED AS A DUPLICATE OF THE FIRST BY SOMEBODY UNDER TIME PRESSURE:
//
//   1. AN ENGINE CHANGE that stops dispatching `securitypolicyviolation` for a refused
//      inline script, or renames what it dispatches.
//   2. A DRIVER CHANGE TO INIT-SCRIPT ISOLATION — `addInitScript` no longer running
//      before the document's own scripts, or running in a world whose events the
//      document never sees. The collector would then be registered too late, or
//      somewhere the refusal cannot reach.
//   3. A SWITCH TO `content-security-policy-report-only`, which reports every
//      violation and refuses none. The header assertion catches that one by equality;
//      the second test catches it independently, because the probe's marker would be
//      present — the script ran.
//
// Every one of the three leaves the first test green while it measures nothing, and
// the first test cannot tell you so. That is the entire argument for the second one.
//
// A `new Function` call from `page.addInitScript` was tried FIRST and is recorded
// because it did NOT work: it raised a violation on WebKit only. Playwright's init
// scripts do not execute against the page's own `script-src` on Chromium or Firefox,
// so a probe written that way would have proven the collector on one engine and
// quietly proven nothing on two. The same fact is why registering the collector cannot
// itself trip the policy under test.
//
// THE EXPECTED POLICY IS SPELLED OUT HERE RATHER THAN IMPORTED FROM THE SERVER, WHICH
// IS THE OPPOSITE OF EVERY OTHER SHARED LITERAL IN THIS PACKAGE. A route or a binding
// name is imported so two copies cannot drift. This one must be able to disagree: the
// assertion's whole job is to fail when somebody weakens the served policy, and a spec
// importing the served value would compare it against itself and pass whatever it
// became. The duplication is the mechanism.

import process from 'node:process';
import { expect, test } from '@playwright/test';

import { REQUIRE_STUDIO_APP_ENV, STUDIO_APP_BUILT, STUDIO_APP_ROOT } from '../playwright.config.js';
import { APP_PATH } from '../src/server.js';

/**
 * The policy the served application must carry, character for character.
 *
 * EQUALITY AND NOT `toContain`. A substring assertion passes against
 * `script-src 'self' 'unsafe-eval'; object-src 'none'`, which is the exact edit this
 * gate exists to catch and the exact edit somebody makes at four in the afternoon to
 * get a build green.
 */
const EXPECTED_POLICY = "script-src 'self'; object-src 'none'";

/**
 * The built-in field types the demonstration content exercises.
 *
 * SIX OF THE ELEVEN, NAMED RATHER THAN COUNTED, AND THE SHORTFALL IS STATED RATHER
 * THAN PAPERED OVER. The fixture widget's revision-4 schema declares these six; it
 * declares no `text`, `markdown`, `url`, `asset-ref`, `group` or `custom` field, so a
 * check written as "every built-in type rendered" would be false here or would have to
 * be satisfied by editing a migration corpus whose convergence properties are asserted
 * by another suite entirely. A closed set is also a stronger assertion than a count: a
 * field type that stopped rendering fails this, and a count would be satisfied by any
 * six.
 */
const EXPECTED_FIELD_TYPES = ['boolean', 'enum', 'markdown-inline', 'number', 'repeat', 'string'];

// A HARD FAILURE AT MODULE LOAD RATHER THAN A SKIP, WHEN THE REPOSITORY'S OWN RUN
// ASKED FOR THE APPLICATION. `pnpm conformance` sets the variable. Without this, a
// forgotten `pnpm --filter @webnubs/studio-harness build` turns the two studio gates
// green by removing them — which is this phase's most common defect, found once per
// plan, and it would be especially galling in the file whose subject is vacuity.
if (process.env[REQUIRE_STUDIO_APP_ENV] === '1' && !STUDIO_APP_BUILT) {
  throw new Error(
    `${REQUIRE_STUDIO_APP_ENV}=1 was set and there is no built application at ` +
      `${STUDIO_APP_ROOT}. The policy and accessibility gates drive that build, and ` +
      'skipping them would report success for two checks that did not run. Run ' +
      '`pnpm --filter @webnubs/studio-harness build` first.',
  );
}

test.describe('the studio under a restrictive content policy', () => {
  // A third party running this suite against their own widget has no `apps/` directory
  // above this package, and these two gates grade our studio rather than their widget.
  // Skipped for them, refused above for us.
  test.skip(!STUDIO_APP_BUILT, 'the studio application is not built in this checkout');

  test('the whole editor lifecycle runs and the policy refuses nothing', async ({ page }) => {
    /**
     * The collector, registered before navigation so it is listening when the first
     * module on the page runs. Registered after navigation it would miss every
     * violation raised while the bundle evaluated, which is where a validator that
     * compiles a schema would raise its own.
     */
    await page.addInitScript(() => {
      const collected = [];
      // Written onto the page as a plain array. It is read back once, at the end.
      globalThis.__webnubsPolicyViolations = collected;
      document.addEventListener('securitypolicyviolation', (event) => {
        collected.push({
          directive: event.effectiveDirective,
          blockedURI: event.blockedURI,
          sample: event.sample,
          source: event.sourceFile,
          line: event.lineNumber,
        });
      });
    });

    const response = await page.goto(APP_PATH);

    // ── The lifecycle, in the order recorded against this build. ──

    // Open at an old revision, so the chain runs and the notice has something to say.
    const notice = page.locator('.wn-migration__heading-text');
    await expect(notice).toHaveText('Content updated from version 1 to version 4');

    // Expand the disclosure: three steps, the last of them lossy.
    await page.locator('.wn-migration__disclosure').click();
    await expect(page.locator('.wn-migration__step')).toHaveCount(3);
    await expect(page.locator('.wn-migration__lossy')).toHaveCount(1);

    // Every field type the content exercises rendered, as a closed set.
    await expect
      .poll(() =>
        page
          .locator('[data-wn-field]')
          .evaluateAll((elements) =>
            [...new Set(elements.map((element) => element.getAttribute('data-wn-field')))].sort(),
          ),
      )
      .toEqual(EXPECTED_FIELD_TYPES);

    // Refused, because two of this content's required fields have no value a migration
    // was allowed to invent (MIGRATE-044). This is the demonstration rather than a
    // failure: the draft opens and will not publish.
    await page.locator('.wn-button--publish').click();
    await expect(page.locator('.wn-refusal')).toBeVisible();
    await expect(page.locator('.wn-refusal__link')).toHaveText([
      'Audience',
      'Weight in Item 1',
      'Weight in Item 2',
    ]);
    // The refusal takes focus at its heading, and the one live region carries it.
    await expect(page.locator('.wn-refusal__heading')).toBeFocused();
    await expect(page.locator('.wn-live-region')).toHaveText(
      'Cannot publish yet — 3 fields need a value',
    );

    // An entry moves focus into the field it names.
    await page.locator('.wn-refusal__link').first().click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.activeElement?.closest('[data-wn-pointer]')?.getAttribute('data-wn-pointer') ??
            null,
        ),
      )
      .toBe('/audience');

    // Attend to all three.
    await page.locator('[data-wn-pointer="/audience"] select').selectOption('learner');
    await page.locator('[data-wn-pointer="/hints/0/weight"] input').fill('1');
    await page.locator('[data-wn-pointer="/hints/1/weight"] input').fill('2');

    // Edit a value into something its own subschema refuses, and see the error chrome.
    // `title` declares `minLength: 1`; the empty string is present and invalid, which
    // is the ORDINARY validation path rather than the needs-attention gate — the key
    // exists, so no refusal summary is rendered and the field carries its own message.
    const title = page.locator('[data-wn-pointer="/title"] input');
    await title.fill('');
    await title.blur();
    await expect(page.locator('[data-wn-pointer="/title"]')).toHaveAttribute(
      'data-wn-invalid',
      'true',
    );

    // And it gates publishing, with no summary. Asserted by the stored document being
    // unchanged rather than by the absence of chrome: "nothing appeared" is what a
    // publish that silently succeeded also looks like.
    await page.locator('.wn-button--publish').click();
    await expect(page.locator('.wn-refusal')).toHaveCount(0);
    await expect(page.locator('.wn-harness__json')).not.toContainText('"configVersion": 4');

    // Fill it, and publish.
    await title.fill('Photosynthesis, revised');
    await title.blur();
    await page.locator('.wn-button--publish').click();

    // ── ASSERTION 1 — ANTI-VACUITY, AND IT COMES FIRST. ──
    //
    // Everything below is a claim about what did NOT happen, and a spec that failed to
    // navigate collects no violations and passes every one of them. So the observable
    // end state of the lifecycle is established before anything else is believed: the
    // document was published, at the revision the chain converged on, carrying the edit
    // made two steps above.
    await expect(page.locator('.wn-harness__json')).toContainText('"configVersion": 4');
    await expect(page.locator('.wn-harness__json')).toContainText('Photosynthesis, revised');
    await expect(page.locator('.wn-field--invalid')).toHaveCount(0);

    // ── ASSERTION 2 — THE POLICY ITSELF. ──
    //
    // On the NAVIGATION response, which is the document the browsing context actually
    // loaded. A second fetch would assert about a second response, and a route that
    // attached the header to one and not the other would satisfy it.
    expect(response, 'the navigation to the application produced no response').not.toBeNull();
    expect(
      response.headers()['content-security-policy'],
      'the served content-security-policy is not the policy this gate asserts. A policy ' +
        'that gained `unsafe-eval`, or lost `object-src`, or disappeared entirely, makes ' +
        'every violation-free result below meaningless.',
    ).toBe(EXPECTED_POLICY);

    // ── ASSERTION 3 — WHAT THE ENGINE REFUSED. ──
    const violations = await page.evaluate(() => globalThis.__webnubsPolicyViolations ?? null);
    expect(violations, 'the collector was never installed on the page').not.toBeNull();
    // Compared as a whole array rather than by length, so a failure names the directive,
    // the blocked address and the offending sample instead of a number.
    expect(violations).toEqual([]);
  });

  test('the violation collector is capable of collecting', async ({ page }) => {
    /**
     * The same collector as the test above, registered the same way, under the same
     * global name. DELIBERATELY THE SAME RATHER THAN A VARIANT: a positive control
     * built on a differently-shaped collector would establish that SOME collector can
     * collect, and the claim needing proof is about THIS one.
     */
    await page.addInitScript(() => {
      const collected = [];
      globalThis.__webnubsPolicyViolations = collected;
      document.addEventListener('securitypolicyviolation', (event) => {
        collected.push({
          directive: event.effectiveDirective,
          blockedURI: event.blockedURI,
          sample: event.sample,
          source: event.sourceFile,
          line: event.lineNumber,
        });
      });
    });

    await page.goto(APP_PATH);

    // THE MANUFACTURED REFUSAL. An inline script element appended to the served
    // document: under `script-src 'self'` the engine must refuse it, and the refusal
    // must reach the collector. This is the probe that fires on all three engines. The
    // header records the one that does NOT — `new Function` from an init script, which
    // fires on WebKit only — and it is recorded so nobody rediscovers it by trying the
    // obvious thing second.
    //
    // ISOLATION IS LOAD-BEARING, AND IT IS STRUCTURAL RATHER THAN ARRANGED. Playwright
    // gives each test its own page context, so the violation and the marker below exist
    // somewhere the lifecycle test never looks — which is why that test can still assert
    // an empty array in this same run. Running the whole file is what confirms it, and
    // a change that made these two tests share a context would fail there rather than
    // here.
    await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'globalThis.__webnubsProbeRan = true;';
      document.head.append(script);
    });

    // ── ASSERTION 1 — THE COLLECTOR SAW THE REFUSAL. ──
    //
    // `expect.poll` waits from the Node side. The header argues at length why an
    // in-page polling helper is forbidden in this file, and every word of it applies to
    // this test as much as to the one above: a helper that evaluated a string on a
    // timer could raise the very violation being counted here, and this test would then
    // pass on the driver's own noise.
    await expect
      .poll(() => page.evaluate(() => globalThis.__webnubsPolicyViolations?.length ?? null), {
        message:
          'the collector recorded nothing for an inline script the policy must have refused. ' +
          'Either the engine stopped dispatching securitypolicyviolation, or the init script ' +
          'no longer registers the listener before the document runs, or the policy stopped ' +
          'being enforced. Each of the three leaves the lifecycle test above green while it ' +
          'measures nothing, which is the whole reason this test exists.',
      })
      .toBeGreaterThan(0);

    // ── ASSERTION 2 — AND THE REFUSAL WAS REAL. ──
    //
    // The marker the inline script would have set, had it run. A collector that
    // recorded an event for a script which nonetheless executed is reporting on
    // something other than enforcement — which is exactly the state a switch to
    // `content-security-policy-report-only` produces, and assertion 1 alone would go on
    // passing through it.
    expect(
      await page.evaluate(() => globalThis.__webnubsProbeRan ?? null),
      'the probe script executed. The violation was reported and the script was not ' +
        'refused, so the collector is observing something other than enforcement.',
    ).toBeNull();
  });
});
