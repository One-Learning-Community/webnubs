// Assertions for the configuration half of spec/protocol/01-element-contract.md: nothing
// interactive before a configuration (LIFECYCLE-010), and a widget's optional `checkConfig`
// (LIFECYCLE-027..030).
//
// WHICH WIDGETS LIFECYCLE-010 IS GRADED FOR. Only one whose own checkConfig refuses `null`, which
// is the widget saying it has a configuration to wait for. One that takes no configuration
// satisfies the requirement trivially, and the suite cannot tell the two apart otherwise.
//
// ONE PAGE, ONE OBSERVATION, FOUR VERDICTS. The method is read off the module's own export
// before anything is defined, so LIFECYCLE-029's "callable before the element is defined" is
// what is exercised rather than assumed. Then the widget is mounted once with no
// configuration, and once with each configuration the method refused, and its shadow root is
// searched for anything a learner could operate.
//
// WHAT THE SUITE ASKS ABOUT. It invents no content (see `runProtocolSuite`): it asks about `{}`,
// `null` and the operator's `--config` when there is one. A widget with no required content
// accepts `{}`, and then LIFECYCLE-030 has nothing refused to grade, which is a `cantTell`
// that says so rather than a pass.
//
// ONLY THE REFUSAL DIRECTION OF LIFECYCLE-030 IS GRADED. "Refused on configuration grounds"
// is a widget's notice, and notices are not machine-readable; an interactive control in the
// root of a widget whose method refused the configuration is.

import {
  MINIMAL_HOST_MODULE,
  REGISTER_MODULE,
  cantTell,
  evaluateGuarded,
  fail,
  pass,
  withHarnessPage,
} from './support.js';

/** The identifiers this assertion returns, in the order it returns them. */
export const CONFIG_CHECK_REQUIREMENTS = Object.freeze([
  'LIFECYCLE-010',
  'LIFECYCLE-028',
  'LIFECYCLE-029',
  'LIFECYCLE-030',
]);

/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @param {{config?: unknown}} [options] The operator's `--config`, asked about beside `{}` and `null`.
 * @returns {Promise<object[]>} One result per identifier in {@link CONFIG_CHECK_REQUIREMENTS}.
 */
// Covers: LIFECYCLE-010, LIFECYCLE-028, LIFECYCLE-029, LIFECYCLE-030
export async function assertConfigCheck(context, widgetUrl, { config } = {}) {
  let results = null;
  const outcome = await withHarnessPage(context, 'LIFECYCLE-029', async (page) => {
    results = grade(await probeConfigCheck(page, widgetUrl, config));
    return results[0];
  });
  // A page that could not be used yields one cantTell; it stands for all four.
  return (
    results ??
    CONFIG_CHECK_REQUIREMENTS.map((id) =>
      cantTell(id, outcome?.detail ?? 'the harness page could not be used'),
    )
  );
}

/** @param {Record<string, any>} probe */
function grade(probe) {
  if (probe.harnessError || probe.importError) {
    const why = probe.harnessError ?? `the module could not be imported: ${probe.importError}`;
    return CONFIG_CHECK_REQUIREMENTS.map((id) => cantTell(id, why));
  }

  const out = [];

  // LIFECYCLE-010: nothing interactive with no configuration. Graded only for a widget whose
  // own checkConfig refuses `null`: a widget with no configuration to wait for satisfies the
  // requirement trivially, and from outside nothing else says which kind a widget is.
  const waitsForConfig = probe.answers.some(
    (answer) => answer.label === 'null' && answer.problems > 0,
  );
  if (!waitsForConfig) {
    out.push(
      cantTell(
        'LIFECYCLE-010',
        probe.declared
          ? 'its checkConfig accepts no configuration (null), so it has none to wait for and the requirement holds trivially.'
          : 'the widget declares no checkConfig, so nothing says whether it has a configuration to wait for; a widget with none satisfies this trivially.',
      ),
    );
  } else if (probe.unconfigured.mountError) {
    out.push(
      cantTell(
        'LIFECYCLE-010',
        `the widget could not be mounted: ${probe.unconfigured.mountError}`,
      ),
    );
  } else if (probe.unconfigured.interactive.length > 0) {
    out.push(
      fail(
        'LIFECYCLE-010',
        `with no configuration delivered, the widget presented ${probe.unconfigured.interactive.join(', ')}. ` +
          'Nothing a learner can operate may appear before the configuration arrives.',
      ),
    );
  } else {
    out.push(
      pass(
        'LIFECYCLE-010',
        'mounted with no configuration, its root held nothing a learner can operate.',
      ),
    );
  }

  if (!probe.declared) {
    const why =
      'the widget declares no checkConfig, which LIFECYCLE-027 makes optional; there is nothing to grade.';
    out.push(
      cantTell('LIFECYCLE-028', why),
      cantTell('LIFECYCLE-029', why),
      cantTell('LIFECYCLE-030', why),
    );
    return out;
  }

  // LIFECYCLE-028: the shape of every answer.
  const malformed = probe.answers.filter((answer) => answer.shapeError !== null);
  out.push(
    malformed.length > 0
      ? fail(
          'LIFECYCLE-028',
          malformed
            .map((answer) => `asked about ${answer.label}, ${answer.shapeError}`)
            .join('; ') +
            '. The answer must be an array of {pointer, message}, the pointer a JSON Pointer and the message a non-empty string.',
        )
      : pass(
          'LIFECYCLE-028',
          `asked about ${probe.answers.map((a) => a.label).join(', ')}; every answer had the documented shape.`,
        ),
  );

  // LIFECYCLE-029: synchronous, no side effect on the document, before any definition.
  const impure = probe.answers.filter((answer) => answer.purityError !== null);
  out.push(
    impure.length > 0
      ? fail(
          'LIFECYCLE-029',
          impure.map((answer) => `asked about ${answer.label}, ${answer.purityError}`).join('; ') +
            '.',
        )
      : pass(
          'LIFECYCLE-029',
          'called on the exported class before any element was defined; every call returned synchronously and left the document unchanged.',
        ),
  );

  // LIFECYCLE-030: a refused configuration presents nothing interactive.
  const refused = probe.answers.filter((answer) => answer.refusedMount !== null);
  if (refused.length === 0) {
    out.push(
      cantTell(
        'LIFECYCLE-030',
        'checkConfig refused none of the configurations the suite asked about, so no refusal could be compared with rendering.',
      ),
    );
  } else {
    const broken = refused.filter((answer) => answer.refusedMount.interactive.length > 0);
    const unmounted = refused.filter((answer) => answer.refusedMount.mountError);
    if (broken.length > 0) {
      out.push(
        fail(
          'LIFECYCLE-030',
          broken
            .map(
              (answer) =>
                `checkConfig refused ${answer.label} but the widget then presented ${answer.refusedMount.interactive.join(', ')}`,
            )
            .join('; ') + '. The method and the rendering must agree.',
        ),
      );
    } else if (unmounted.length === refused.length) {
      out.push(
        cantTell(
          'LIFECYCLE-030',
          `the widget could not be mounted: ${unmounted[0].refusedMount.mountError}`,
        ),
      );
    } else {
      out.push(
        pass(
          'LIFECYCLE-030',
          `mounted with each configuration checkConfig refused (${refused.map((a) => a.label).join(', ')}); none presented anything a learner can operate. Only the refusal direction is graded.`,
        ),
      );
    }
  }
  return out;
}

/**
 * The page-side observation.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} widgetUrl
 * @param {unknown} config
 */
async function probeConfigCheck(page, widgetUrl, config) {
  const evaluated = await evaluateGuarded(
    page,
    async ({ url, registerModule, hostModule, operatorConfig }) => {
      const describe = (error) => {
        try {
          const message = error === null || error === undefined ? null : error.message;
          if (typeof message === 'string' && message !== '') return message.slice(0, 400);
        } catch {
          // The value's own accessor threw; try coercion.
        }
        try {
          const coerced = String(error);
          if (typeof coerced === 'string' && coerced !== '') return coerced.slice(0, 400);
        } catch {
          // Coercion is a property access in disguise, and it threw too.
        }
        return 'a thrown value whose own description could not be read';
      };
      const INTERACTIVE =
        'button, input, select, textarea, a[href], [contenteditable=""], [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
      const interactiveIn = (element) => {
        const root = element.shadowRoot;
        if (!root) return [];
        return [...root.querySelectorAll(INTERACTIVE)].map((node) => `<${node.localName}>`);
      };
      const nodeCount = () =>
        document.getElementsByTagName('*').length + document.body.textContent.length;
      const nextTasks = async (n) => {
        for (let i = 0; i < n; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
      };

      let namespace;
      try {
        namespace = await import(url);
      } catch (error) {
        return { importError: describe(error) };
      }
      const WidgetClass = namespace?.WidgetClass;
      let method;
      try {
        method = WidgetClass?.checkConfig;
      } catch (error) {
        return { importError: `reading WidgetClass.checkConfig threw: ${describe(error)}` };
      }
      const declared = typeof method === 'function';

      const asked = [
        { label: '{}', config: {} },
        { label: 'null', config: null },
      ];
      if (operatorConfig !== null)
        asked.push({ label: 'the operator configuration', config: operatorConfig });

      const shapeOf = (answer) => {
        if (!Array.isArray(answer))
          return `it returned ${answer === null ? 'null' : typeof answer}, not an array`;
        for (const [index, problem] of answer.entries()) {
          if (problem === null || typeof problem !== 'object')
            return `problem ${index} is not an object`;
          if (
            typeof problem.pointer !== 'string' ||
            !(problem.pointer === '' || problem.pointer.startsWith('/'))
          ) {
            return `problem ${index}'s pointer is not a JSON Pointer`;
          }
          if (typeof problem.message !== 'string' || problem.message.trim() === '') {
            return `problem ${index}'s message is not a non-empty string`;
          }
        }
        return null;
      };

      const answers = [];
      if (declared) {
        for (const { label, config } of asked) {
          const before = nodeCount();
          let answer;
          let purityError = null;
          try {
            answer = WidgetClass.checkConfig(config, { locale: 'en' });
          } catch (error) {
            answers.push({
              label,
              shapeError: `it threw: ${describe(error)}`,
              purityError: null,
              problems: 0,
              config,
            });
            continue;
          }
          if (answer !== null && typeof answer?.then === 'function')
            purityError = 'it returned a promise rather than an answer';
          else if (nodeCount() !== before) purityError = 'the document changed during the call';
          const shapeError = purityError === null ? shapeOf(answer) : null;
          answers.push({
            label,
            shapeError,
            purityError,
            problems: shapeError === null && purityError === null ? answer.length : 0,
            config,
          });
        }
      }

      const { resolveElement } = await import(registerModule);
      const { createMinimalHost } = await import(hostModule);
      const host = createMinimalHost();
      const mountWith = async (withConfig, value) => {
        try {
          const tagName = await resolveElement(url);
          const element = withConfig
            ? host.mount(tagName, window.__webnubs.mount, value)
            : host.mount(tagName, window.__webnubs.mount);
          await nextTasks(3);
          if (element.updateComplete) await element.updateComplete;
          const interactive = interactiveIn(element);
          element.remove();
          return { mountError: null, interactive };
        } catch (error) {
          return { mountError: describe(error), interactive: [] };
        }
      };

      const unconfigured = await mountWith(false);
      for (const answer of answers) {
        answer.refusedMount =
          answer.problems > 0 && answer.config !== null
            ? await mountWith(true, answer.config)
            : null;
        delete answer.config;
      }
      return { declared, answers, unconfigured };
    },
    {
      url: widgetUrl,
      registerModule: REGISTER_MODULE,
      hostModule: MINIMAL_HOST_MODULE,
      operatorConfig: config === undefined ? null : config,
    },
  );
  if (evaluated.harnessError)
    return { harnessError: `${evaluated.harnessError} (the page-side evaluation never completed)` };
  return evaluated.value;
}
