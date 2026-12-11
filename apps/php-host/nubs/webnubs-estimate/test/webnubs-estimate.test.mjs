// Behaviour tests for webnubs-estimate, in real Chromium, Firefox and WebKit.
//
//   node --test test/webnubs-estimate.test.mjs
//   NUB_ENGINES=chromium node --test test/webnubs-estimate.test.mjs
//
// Each page is served from memory by request interception: an index page and the nub's own
// bytes read from disk. Nothing else from any repository reaches the page. A recording host
// answers the discovery event and logs every service call, so these tests prove the
// obligations the conformance suite does not grade (lifecycle, state, telemetry payloads).

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import playwright from 'playwright';

// The conformance suite's own axe wrapper, reached by path because this nub is not a
// workspace package. No rule configuration is added: that is the suite's stance.
import { analyseRaw } from '../../../../../packages/conformance/src/assertions/index.js';

const NUB_DIR = fileURLToPath(new URL('../', import.meta.url));
const ORIGIN = 'https://olc.test';
const ENGINES = (process.env.NUB_ENGINES ?? 'chromium,firefox,webkit')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

const FILES = {
    '/webnubs-estimate.js': 'webnubs-estimate.js',
    '/standalone/register.js': 'standalone/register.js',
};

const INDEX = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>webnubs-estimate behaviour test</title></head>
  <body><main><h1>Test page</h1><button id="outside" type="button">Outside</button></main></body>
</html>`;

const CORRECT = 'Correct. Your estimate is within the accepted range.';
const INCORRECT = 'Not quite. Your estimate is outside the accepted range.';
const INVALID = 'Enter a number, for example 42 or 3.5.';
const NO_CONTENT = 'This estimation activity has no content yet.';
const BAD_SETTINGS =
    "This estimation activity can't be shown because its settings aren't complete or valid. " +
    "This isn't a problem with your work. Please let your instructor or the site administrator know.";

const EARTH = {
    prompt: 'Estimate the distance around the Earth at the equator.',
    answer: 40075,
    tolerance: 2000,
    unit: 'km',
};

/**
 * Installed before any page script runs. Answers `webnubs:host` on the document and logs
 * every call. Behaviour is switched through `window.__olc`.
 */
function installRecordingHost() {
    const copy = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
    const h = {
        answer: true,
        version: '0.4.0-draft',
        read: 'none',
        readValue: undefined,
        write: 'ok',
        discoveries: 0,
        log: [],
        releaseRead: null,
        writeSignals: [],
        discards: [],
        warnings: [],
    };
    window.__olc = h;

    const grant = Object.freeze({
        readState(...args) {
            const [scope, options] = args;
            h.log.push({
                call: 'readState',
                argc: args.length,
                scope: copy(scope),
                signal: options?.signal instanceof AbortSignal,
            });
            if (h.read === 'never') return new Promise(() => {});
            if (h.read === 'late') {
                return new Promise((resolve) => {
                    h.releaseRead = () => resolve({ ok: true, found: true, value: h.readValue });
                });
            }
            if (h.read === 'found')
                return Promise.resolve({ ok: true, found: true, value: h.readValue });
            return Promise.resolve({ ok: true, found: false });
        },
        writeState(...args) {
            const [scope, value, options] = args;
            h.writeSignals.push(options?.signal);
            h.log.push({
                call: 'writeState',
                argc: args.length,
                scope: copy(scope),
                value: copy(value),
                signal: options?.signal instanceof AbortSignal,
                aborted: options?.signal?.aborted === true,
            });
            if (h.write === 'never') return new Promise(() => {});
            if (h.write === 'fail') return Promise.resolve({ ok: false, code: 'budget' });
            return Promise.resolve({ ok: true });
        },
        recordEvent(...args) {
            h.log.push({ call: 'recordEvent', argc: args.length, event: copy(args[0]) });
        },
        announce(...args) {
            h.log.push({ call: 'announce', argc: args.length, text: args[0] });
        },
    });

    document.addEventListener('webnubs:host', (event) => {
        h.discoveries += 1;
        if (!h.answer) return;
        event.stopPropagation();
        event.detail.version = h.version;
        event.detail.connect = async (request) => {
            h.log.push({ call: 'connect', capabilities: [...(request?.capabilities ?? [])] });
            return grant;
        };
    });

    document.addEventListener('webnubs-state-discarded', (event) => {
        h.discards.push(event.detail?.reason);
    });

    const warn = console.warn.bind(console);
    console.warn = (...args) => {
        h.warnings.push(args.map(String).join(' '));
        warn(...args);
    };
}

/** Open a fresh page on the in-memory origin, with the recording host installed. */
async function open(browser, { init } = {}) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));

    await page.route(`${ORIGIN}/**`, async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/') {
            await route.fulfill({ status: 200, contentType: 'text/html', body: INDEX });
            return;
        }
        if (Object.hasOwn(FILES, path)) {
            const body = await readFile(NUB_DIR + FILES[path]);
            await route.fulfill({ status: 200, contentType: 'text/javascript', body });
            return;
        }
        await route.fulfill({ status: 404, body: 'not found' });
    });

    await page.addInitScript(installRecordingHost);
    if (init) await page.addInitScript(init);
    await page.goto(`${ORIGIN}/`);

    return {
        page,
        errors,
        async close() {
            await context.close();
            assert.deepEqual(errors, [], 'the page raised an error');
        },
    };
}

/** Set host switches on the page. */
function host(page, switches) {
    return page.evaluate((s) => Object.assign(window.__olc, s), switches);
}

/** Wait for queued tasks (connection, restore) to settle. */
function settle(page, ms = 30) {
    return page.evaluate((delay) => new Promise((resolve) => setTimeout(resolve, delay)), ms);
}

/**
 * Register through the sidecar, create the element, set properties the way the viewer does
 * (before append), append it inside <main>, and let the connection settle.
 */
async function mount(page, options = {}) {
    await page.evaluate(
        async ({ hasConfig, config, props }) => {
            if (!customElements.get('webnubs-estimate')) {
                await import('https://olc.test/standalone/register.js');
            }
            const element = document.createElement('webnubs-estimate');
            if (hasConfig) element.config = config;
            for (const [key, value] of Object.entries(props ?? {})) element[key] = value;
            document.querySelector('main').append(element);
            window.__el = element;
        },
        {
            hasConfig: Object.hasOwn(options, 'config'),
            config: options.config,
            props: options.props,
        },
    );
    await settle(page);
}

/** The recorded host log, optionally filtered to one call name. */
async function calls(page, name) {
    const log = await page.evaluate(() => window.__olc.log);
    return name === undefined ? log : log.filter((entry) => entry.call === name);
}

/** A snapshot of what the widget is showing. */
function view(page) {
    return page.evaluate(() => {
        const element = window.__el;
        const root = element.shadowRoot;
        if (root === null) return { open: false };
        const input = root.querySelector('input');
        const buttons = [...root.querySelectorAll('button')];
        const check = buttons.find((b) => b.textContent === 'Check answer');
        const again = buttons.find((b) => b.textContent === 'Try again');
        const note = root.getElementById('save-note');
        return {
            open: true,
            text: root.textContent,
            controls: root.querySelectorAll('button, input, select, textarea').length,
            paragraphs: root.querySelectorAll('p').length,
            prompt: root.getElementById('prompt')?.textContent ?? null,
            promptLang: root.getElementById('prompt')?.getAttribute('lang') ?? null,
            unit: root.getElementById('unit')?.textContent ?? null,
            unitLang: root.getElementById('unit')?.getAttribute('lang') ?? null,
            value: input?.value ?? null,
            readOnly: input?.readOnly ?? null,
            invalid: input?.getAttribute('aria-invalid') ?? null,
            feedback: root.getElementById('feedback')?.textContent ?? null,
            checkHidden: check?.hidden ?? null,
            againHidden: again?.hidden ?? null,
            note: note && !note.hidden ? note.textContent : null,
            active: root.activeElement?.textContent || root.activeElement?.id || null,
            documentActive: document.activeElement?.id || document.activeElement?.localName || null,
        };
    });
}

/**
 * Type a value and press Check, entirely in the page. Returns what the feedback said and
 * whether the input was flagged; then presses Try again if it is showing.
 */
function judge(page, text, { retry = true } = {}) {
    return page.evaluate(
        async ({ text, retry }) => {
            const root = window.__el.shadowRoot;
            const input = root.querySelector('input');
            input.value = text;
            input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            [...root.querySelectorAll('button')]
                .find((b) => b.textContent === 'Check answer')
                .click();
            await new Promise((resolve) => setTimeout(resolve, 0));
            const result = {
                feedback: root.getElementById('feedback').textContent,
                invalid: input.getAttribute('aria-invalid'),
            };
            const again = [...root.querySelectorAll('button')].find(
                (b) => b.textContent === 'Try again',
            );
            if (retry && again && !again.hidden) again.click();
            return result;
        },
        { text, retry },
    );
}

const NOT_SAVED = 'This answer was not saved.';

/**
 * Counts every way the widget could read its environment (A11Y-012): matchMedia, and a
 * `lang` read through getAttribute or the property on any element outside the widget's own
 * shadow root.
 */
function installEnvironmentSpy() {
    const spy = { matchMedia: 0, lang: 0 };
    window.__spy = spy;
    const outside = (node) => {
        const root = node?.getRootNode?.();
        return !(root instanceof ShadowRoot && root.host.localName === 'webnubs-estimate');
    };
    const matchMedia = window.matchMedia;
    window.matchMedia = function (...args) {
        spy.matchMedia += 1;
        return matchMedia.apply(this, args);
    };
    const getAttribute = Element.prototype.getAttribute;
    Element.prototype.getAttribute = function (name) {
        if (String(name).toLowerCase() === 'lang' && outside(this)) spy.lang += 1;
        return getAttribute.call(this, name);
    };
    const lang = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'lang');
    Object.defineProperty(HTMLElement.prototype, 'lang', {
        ...lang,
        get() {
            if (outside(this)) spy.lang += 1;
            return lang.get.call(this);
        },
    });
}

/** Structural accessibility checks over the current element's shadow root (A11Y-001/003/005). */
function audit(page) {
    return page.evaluate(() => {
        const root = window.__el.shadowRoot;
        const problems = [];
        const live = new Set(['status', 'alert', 'log', 'marquee', 'timer']);
        for (const element of root.querySelectorAll('*')) {
            if (element.hasAttribute('aria-live'))
                problems.push(`aria-live on ${element.localName}`);
            if (live.has(element.getAttribute('role')))
                problems.push(`live role on ${element.localName}`);
            if (element.localName === 'output') problems.push('an output element');
            for (const attribute of ['aria-describedby', 'aria-labelledby']) {
                for (const token of (element.getAttribute(attribute) ?? '')
                    .split(/\s+/)
                    .filter(Boolean)) {
                    if (root.getElementById(token) === null)
                        problems.push(`${attribute} → ${token}`);
                }
            }
            if (element.localName === 'label' && element.htmlFor !== '') {
                if (root.getElementById(element.htmlFor) === null)
                    problems.push(`for → ${element.htmlFor}`);
            }
        }
        const input = root.querySelector('input');
        if (input && input.labels.length !== 1)
            problems.push(`input has ${input.labels.length} labels`);
        return problems;
    });
}

/** The count of events and announcements recorded so far. */
async function traffic(page) {
    const log = await calls(page);
    return log.filter((entry) => entry.call === 'recordEvent' || entry.call === 'announce').length;
}

for (const engine of ENGINES) {
    describe(engine, () => {
        let browser;

        before(async () => {
            browser = await playwright[engine].launch();
        });

        after(async () => {
            await browser?.close();
        });

        it('T1: constructing the element discovers nothing and calls nothing', async () => {
            const t = await open(browser);
            await t.page.evaluate(async () => {
                await import('https://olc.test/standalone/register.js');
                window.__made = document.createElement('webnubs-estimate');
                window.__made2 = new (customElements.get('webnubs-estimate'))();
            });
            await settle(t.page);
            assert.equal(await t.page.evaluate(() => window.__olc.discoveries), 0);
            assert.deepEqual(await calls(t.page), []);

            await t.page.evaluate(() => document.querySelector('main').append(window.__made));
            await settle(t.page);
            assert.equal(await t.page.evaluate(() => window.__olc.discoveries), 1);
            await t.close();
        });

        it('T2: no config or an invalid config shows a notice and no control', async () => {
            const t = await open(browser);
            const cases = [
                { label: 'no config', options: {}, text: NO_CONTENT },
                { label: '{}', options: { config: {} }, text: BAD_SETTINGS },
                {
                    label: 'empty prompt',
                    options: { config: { prompt: '', answer: 1, tolerance: 0 } },
                },
                {
                    label: 'string answer',
                    options: { config: { prompt: 'x', answer: '5', tolerance: 0 } },
                },
                {
                    label: 'negative tolerance',
                    options: { config: { prompt: 'x', answer: 5, tolerance: -1 } },
                },
                {
                    label: 'numeric unit',
                    options: { config: { prompt: 'x', answer: 5, tolerance: 0, unit: 7 } },
                },
                {
                    label: 'extra key',
                    options: { config: { prompt: 'x', answer: 5, tolerance: 0, extra: true } },
                },
                { label: 'null', options: { config: null } },
                { label: 'array', options: { config: [1, 2] } },
            ];
            for (const c of cases) {
                await mount(t.page, c.options);
                const v = await view(t.page);
                assert.equal(v.open, true, `${c.label}: shadow root is not open`);
                assert.equal(v.controls, 0, `${c.label}: a control was rendered`);
                assert.equal(v.paragraphs, 1, `${c.label}: expected one notice paragraph`);
                assert.equal(v.text, c.text ?? BAD_SETTINGS, `${c.label}: wrong notice`);
                await t.page.evaluate(() => window.__el.remove());
            }
            await t.close();
        });

        it('T3: prompt and unit render as text, never as markup', async () => {
            const t = await open(browser);
            const prompt = '<img src=x onerror="window.__pwned=1"><b>bold</b>';
            await mount(t.page, { config: { prompt, answer: 1, tolerance: 0, unit: '<i>km</i>' } });
            await settle(t.page, 100);
            const v = await view(t.page);
            assert.equal(v.prompt, prompt);
            assert.equal(v.unit, '<i>km</i>');
            const leaked = await t.page.evaluate(() => ({
                elements: window.__el.shadowRoot.querySelectorAll('img, b, i').length,
                pwned: window.__pwned,
            }));
            assert.deepEqual(leaked, { elements: 0, pwned: undefined });
            await t.close();
        });

        it('T4: judging is inclusive, and refuses non-numbers', async () => {
            const t = await open(browser);
            await mount(t.page, { config: EARTH });
            assert.equal((await judge(t.page, '41000')).feedback, CORRECT);
            assert.equal((await judge(t.page, '42075')).feedback, CORRECT);
            assert.equal((await judge(t.page, '42076')).feedback, INCORRECT);
            assert.equal((await judge(t.page, '38075')).feedback, CORRECT);
            await t.page.evaluate(() => window.__el.remove());

            await mount(t.page, {
                config: { prompt: 'p', answer: 3.5, tolerance: 0 },
                props: { contentLanguage: 'de' },
            });
            assert.equal((await judge(t.page, '3,5')).feedback, CORRECT);
            await t.page.evaluate(() => window.__el.remove());

            await mount(t.page, { config: { prompt: 'p', answer: 0.3, tolerance: 0.1 } });
            assert.equal((await judge(t.page, '0.4')).feedback, CORRECT);
            assert.equal((await judge(t.page, '0.41')).feedback, INCORRECT);
            await t.page.evaluate(() => window.__el.remove());

            await mount(t.page, { config: { prompt: 'p', answer: 0, tolerance: 0 } });
            assert.equal((await judge(t.page, '-0')).feedback, CORRECT);

            const responded = (await calls(t.page, 'recordEvent')).filter(
                (entry) => entry.event.verb === 'item.responded',
            ).length;
            for (const bad of ['abc', '', '1,,000', '1e3', '4 2']) {
                const result = await judge(t.page, bad);
                assert.equal(result.feedback, INVALID, `"${bad}" was not refused`);
                assert.equal(result.invalid, 'true', `"${bad}" did not set aria-invalid`);
            }
            const after = (await calls(t.page, 'recordEvent')).filter(
                (entry) => entry.event.verb === 'item.responded',
            ).length;
            assert.equal(after, responded, 'an invalid entry recorded item.responded');
            await t.close();
        });

        it('T10: estimates parse against the contentLanguage separators', async () => {
            const t = await open(browser);
            const responded = async () =>
                (await calls(t.page, 'recordEvent'))
                    .filter((entry) => entry.event.verb === 'item.responded')
                    .map((entry) => entry.event.payload.response);
            const cases = [
                ['en', '40,075', 40075],
                ['en', '40075.5', 40075.5],
                ['en', '1,234,567', 1234567],
                ['en', '1,000.5', 1000.5],
                ['de', '40.075', 40075],
                ['de', '40,5', 40.5],
                ['fr', '40 075,5', 40075.5],
                ['', '40,075', 40075],
                ['not a tag!', '40,075', 40075],
            ];
            for (const [language, text, expected] of cases) {
                await mount(t.page, { config: EARTH, props: { contentLanguage: language } });
                const before = (await responded()).length;
                const result = await judge(t.page, text);
                const after = await responded();
                assert.notEqual(result.feedback, INVALID, `${language}: "${text}" was refused`);
                assert.equal(after.length, before + 1, `${language}: "${text}" recorded nothing`);
                assert.equal(after.at(-1), expected, `${language}: "${text}"`);
                await t.page.evaluate(() => window.__el.remove());
            }

            const rubbish = [
                ['en', ['abc', '1e3', '4 2', '1,,000', '12,34', '40.075.5', '1,0000', '.', '-']],
                ['de', ['abc', '3.5', '40,075,5', '1.2.3']],
                ['', ['abc', '12,34']],
            ];
            for (const [language, texts] of rubbish) {
                await mount(t.page, { config: EARTH, props: { contentLanguage: language } });
                const before = await calls(t.page, 'recordEvent');
                for (const text of texts) {
                    const result = await judge(t.page, text);
                    assert.equal(result.invalid, 'true', `${language}: "${text}" was accepted`);
                    assert.match(result.feedback, /^Enter a number, for example 42 or 3[.,]5\.$/);
                }
                const verbs = (await calls(t.page, 'recordEvent'))
                    .slice(before.length)
                    .map((entry) => entry.event.verb);
                assert.deepEqual(
                    verbs.filter((verb) => verb !== 'attempt.started'),
                    [],
                    `${language}: rubbish recorded a response or a score`,
                );
                await t.page.evaluate(() => window.__el.remove());
            }
            await t.close();
        });

        it('T5: telemetry is exactly the locked events, one argument each', async () => {
            const t = await open(browser);
            await mount(t.page, { config: EARTH });
            assert.deepEqual(
                await calls(t.page, 'recordEvent'),
                [],
                'an event was recorded on connect',
            );

            const widget = t.page.locator('webnubs-estimate');
            await widget.locator('input').fill('41000');
            await widget.getByRole('button', { name: 'Check answer' }).click();
            await widget.getByRole('button', { name: 'Try again' }).click();
            await widget.locator('input').fill('43000');
            await widget.getByRole('button', { name: 'Check answer' }).click();

            const recorded = await calls(t.page, 'recordEvent');
            for (const entry of recorded) {
                assert.equal(entry.argc, 1, 'recordEvent was called with more than one argument');
                assert.deepEqual(Object.keys(entry.event).sort(), ['payload', 'verb']);
            }
            assert.deepEqual(
                recorded.map((entry) => entry.event),
                [
                    { verb: 'attempt.started', payload: {} },
                    {
                        verb: 'item.responded',
                        payload: {
                            itemId: 'estimate',
                            itemKind: 'numeric',
                            response: 41000,
                            judgement: 'correct',
                        },
                    },
                    { verb: 'result.scored', payload: { score: 1, complete: true } },
                    { verb: 'attempt.started', payload: {} },
                    {
                        verb: 'item.responded',
                        payload: {
                            itemId: 'estimate',
                            itemKind: 'numeric',
                            response: 43000,
                            judgement: 'incorrect',
                        },
                    },
                    { verb: 'result.scored', payload: { score: 0, complete: true } },
                ],
            );
            await t.close();
        });

        it('T6: every check announces exactly the feedback text once', async () => {
            const t = await open(browser);
            await mount(t.page, { config: EARTH });
            const shown = [];
            for (const text of ['', '41000', '50000'])
                shown.push((await judge(t.page, text)).feedback);
            const announced = await calls(t.page, 'announce');
            assert.deepEqual(
                announced.map((entry) => entry.argc),
                [1, 1, 1],
            );
            assert.deepEqual(
                announced.map((entry) => entry.text),
                shown,
            );
            assert.deepEqual(shown, [INVALID, CORRECT, INCORRECT]);
            await t.close();
        });

        it('T7: focus() follows FOCUS-001, -002 and -005', async () => {
            const t = await open(browser);
            await mount(t.page);
            const bare = await t.page.evaluate(() => ({
                length: window.__el.focus.length,
                result: window.__el.focus(),
            }));
            assert.deepEqual(bare, { length: 0, result: false });
            await t.page.evaluate(() => window.__el.remove());

            await mount(t.page, { config: EARTH });
            const configured = await t.page.evaluate(() => {
                const result = window.__el.focus();
                return { result, input: window.__el.shadowRoot.activeElement?.id };
            });
            assert.deepEqual(configured, { result: true, input: 'answer' });

            const widget = t.page.locator('webnubs-estimate');
            await widget.locator('input').fill('41000');
            await widget.getByRole('button', { name: 'Check answer' }).click();
            assert.equal(
                (await view(t.page)).active,
                'Try again',
                'Check did not move focus to Try again',
            );

            await t.page.locator('#outside').focus();
            const judged = await t.page.evaluate(() => ({
                result: window.__el.focus(),
                active: window.__el.shadowRoot.activeElement?.textContent,
            }));
            assert.deepEqual(judged, { result: true, active: 'Try again' });

            await t.page.locator('#outside').focus();
            const detached = await t.page.evaluate(() => {
                window.__el.remove();
                return { result: window.__el.focus(), active: document.activeElement?.id };
            });
            assert.deepEqual(detached, { result: false, active: 'outside' });
            await t.close();
        });

        it('T11: checkConfig answers what render refuses, with pointers (LIFECYCLE-027..030)', async () => {
            const t = await open(browser);
            const answers = await t.page.evaluate(async () => {
                await import('https://olc.test/standalone/register.js');
                const Widget = customElements.get('webnubs-estimate');
                const ask = (config) => Widget.checkConfig(config, { locale: 'en' });
                return {
                    valid: ask({ prompt: 'How far?', answer: 5, tolerance: 1, unit: 'km' }),
                    empty: ask({}),
                    prompt: ask({ prompt: ' ', answer: 1, tolerance: 0 }),
                    answer: ask({ prompt: 'x', answer: '5', tolerance: 0 }),
                    tolerance: ask({ prompt: 'x', answer: 5, tolerance: -1 }),
                    unit: ask({ prompt: 'x', answer: 5, tolerance: 0, unit: 7 }),
                    extra: ask({ prompt: 'x', answer: 5, tolerance: 0, extra: true }),
                    none: ask(null),
                    array: ask([1, 2]),
                };
            });
            const pointers = (problems) => problems.map((problem) => problem.pointer);
            assert.deepEqual(answers.valid, []);
            assert.deepEqual(pointers(answers.empty), ['/prompt', '/answer', '/tolerance']);
            assert.deepEqual(pointers(answers.prompt), ['/prompt']);
            assert.deepEqual(pointers(answers.answer), ['/answer']);
            assert.deepEqual(pointers(answers.tolerance), ['/tolerance']);
            assert.deepEqual(pointers(answers.unit), ['/unit']);
            assert.deepEqual(pointers(answers.extra), ['/extra']);
            assert.deepEqual(pointers(answers.none), ['']);
            assert.deepEqual(pointers(answers.array), ['']);
            for (const problems of Object.values(answers)) {
                for (const problem of problems) assert.match(problem.message, /\S/);
            }
            await t.close();
        });

        it('T8: with no host on the page it still renders and judges', async () => {
            const t = await open(browser);
            await host(t.page, { answer: false });
            await mount(t.page, { config: EARTH });
            assert.equal(await t.page.evaluate(() => window.__olc.discoveries), 1);
            assert.equal((await judge(t.page, '41000')).feedback, CORRECT);
            assert.deepEqual(await calls(t.page), []);
            await t.close();
        });

        it('T9: an incompatible host gets a refusal notice naming both revisions', async () => {
            const t = await open(browser);
            await host(t.page, { version: '1.0.0' });
            await mount(t.page, { config: EARTH });
            const v = await view(t.page);
            assert.equal(v.controls, 0);
            assert.match(v.text, /1\.0\.0/);
            assert.match(v.text, /0\.4\.0-draft/);
            assert.deepEqual(await calls(t.page, 'connect'), []);
            await t.close();
        });

        it('S1: a valid check writes the locked record under the host-set scope, with a signal', async () => {
            const t = await open(browser);
            await mount(t.page, {
                config: EARTH,
                props: { contentInstanceId: 'ci-1', widgetId: 'w-1' },
            });
            await judge(t.page, '41000', { retry: false });
            await settle(t.page);
            const writes = await calls(t.page, 'writeState');
            assert.equal(writes.length, 1);
            assert.equal(writes[0].argc, 3);
            assert.deepEqual(writes[0].scope, { contentInstanceId: 'ci-1', widgetId: 'w-1' });
            assert.deepEqual(writes[0].value, {
                stateVersion: 1,
                payload: { response: '41000', judgement: 'correct' },
            });
            assert.equal(writes[0].signal, true);
            await t.close();
        });

        it('S2: a failed write shows a non-live not-saved note; nothing ever says saved', async () => {
            const t = await open(browser);
            await host(t.page, { write: 'fail' });
            await mount(t.page, { config: EARTH });
            await judge(t.page, '41000', { retry: false });
            await settle(t.page);
            assert.equal((await view(t.page)).note, NOT_SAVED);
            const noteAttributes = await t.page.evaluate(() => {
                const note = window.__el.shadowRoot.getElementById('save-note');
                return { live: note.getAttribute('aria-live'), role: note.getAttribute('role') };
            });
            assert.deepEqual(noteAttributes, { live: null, role: null });
            const announced = (await calls(t.page, 'announce')).map((entry) => entry.text);
            assert.equal(announced.includes(NOT_SAVED), false, 'the not-saved note was announced');

            await t.page
                .locator('webnubs-estimate')
                .getByRole('button', { name: 'Try again' })
                .click();
            assert.equal((await view(t.page)).note, null, 'Try again did not hide the note');

            await host(t.page, { write: 'ok' });
            await judge(t.page, '41000', { retry: false });
            await settle(t.page);
            const v = await view(t.page);
            assert.equal(v.note, null, 'a successful write left the note showing');
            assert.doesNotMatch(v.text.replaceAll(NOT_SAVED, ''), /saved/i);
            await t.close();
        });

        it('S3: a host that never answers cannot block the widget, which stops waiting itself', async () => {
            const t = await open(browser);
            await host(t.page, { read: 'never', write: 'never' });
            await mount(t.page, { config: EARTH });
            assert.ok((await view(t.page)).controls > 0, 'the view waited on the read');
            assert.equal((await judge(t.page, '41000', { retry: false })).feedback, CORRECT);
            await t.page.waitForFunction(
                () => {
                    const note = window.__el.shadowRoot.getElementById('save-note');
                    return !note.hidden && note.textContent === 'This answer was not saved.';
                },
                null,
                { timeout: 7000 },
            );
            await t.close();
        });

        it('S4: a valid stored record restores silently on connect', async () => {
            const t = await open(browser);
            await host(t.page, {
                read: 'found',
                readValue: {
                    stateVersion: 1,
                    payload: { response: '41000', judgement: 'correct' },
                },
            });
            await t.page.locator('#outside').focus();
            await mount(t.page, { config: EARTH });
            await settle(t.page);
            const v = await view(t.page);
            assert.equal(v.value, '41000');
            assert.equal(v.readOnly, true);
            assert.equal(v.feedback, CORRECT);
            assert.equal(v.againHidden, false);
            assert.equal(v.documentActive, 'outside', 'restore moved focus');
            assert.equal(await traffic(t.page), 0, 'restore emitted an event or an announcement');

            await t.page
                .locator('webnubs-estimate')
                .getByRole('button', { name: 'Try again' })
                .click();
            const events = (await calls(t.page, 'recordEvent')).map((entry) => entry.event);
            assert.deepEqual(events, [{ verb: 'attempt.started', payload: {} }]);
            await t.close();
        });

        it('S5: an unknown or uninterpretable record is discarded whole and reported', async () => {
            const t = await open(browser);
            const payload = { response: '41000', judgement: 'correct' };
            const cases = [
                { value: { stateVersion: 2, payload }, reason: 'unknown-version' },
                { value: { stateVersion: 1, payload: { response: 'abc', judgement: 'correct' } } },
                { value: { stateVersion: 1, payload: { response: '5', judgement: 'maybe' } } },
                { value: { stateVersion: 1, payload: { response: '5', judgement: null } } },
                { value: { stateVersion: 1 } },
                { value: 'junk' },
            ];
            let seen = 0;
            for (const c of cases) {
                await host(t.page, { read: 'found', readValue: c.value });
                await mount(t.page, { config: EARTH });
                await settle(t.page);
                const v = await view(t.page);
                const label = JSON.stringify(c.value);
                assert.deepEqual(
                    { value: v.value, readOnly: v.readOnly, feedback: v.feedback },
                    { value: '', readOnly: false, feedback: '' },
                    `${label} was partially adopted`,
                );
                const report = await t.page.evaluate(() => ({
                    discards: window.__olc.discards,
                    warnings: window.__olc.warnings.filter((w) =>
                        w.startsWith('[webnubs-estimate]'),
                    ),
                }));
                seen += 1;
                assert.equal(
                    report.discards.length,
                    seen,
                    `${label}: no discard event reached document`,
                );
                assert.equal(report.discards.at(-1), c.reason ?? 'uninterpretable');
                assert.equal(
                    report.warnings.length,
                    seen,
                    `${label}: expected one console warning`,
                );
                await t.page.evaluate(() => window.__el.remove());
            }
            await t.close();
        });

        it('S6: a record that arrives after the learner has typed is not adopted', async () => {
            const t = await open(browser);
            await host(t.page, {
                read: 'late',
                readValue: {
                    stateVersion: 1,
                    payload: { response: '41000', judgement: 'correct' },
                },
            });
            await mount(t.page, { config: EARTH });
            await t.page.locator('webnubs-estimate input').fill('123');
            await t.page.evaluate(() => window.__olc.releaseRead());
            await settle(t.page);
            const v = await view(t.page);
            assert.equal(v.value, '123');
            assert.equal(v.readOnly, false);
            assert.deepEqual(await t.page.evaluate(() => window.__olc.discards), ['superseded']);
            await t.close();
        });

        it('L1: replacing config updates in place, starts a fresh attempt, and moves nothing', async () => {
            const t = await open(browser);
            await mount(t.page, { config: EARTH });
            await judge(t.page, '41000', { retry: false });
            await settle(t.page);
            await t.page.locator('#outside').focus();
            const before = await traffic(t.page);
            const writes = (await calls(t.page, 'writeState')).length;
            const same = await t.page.evaluate(() => {
                const input = window.__el.shadowRoot.querySelector('input');
                window.__el.config = { ...window.__el.config, prompt: 'A new prompt' };
                return input === window.__el.shadowRoot.querySelector('input');
            });
            assert.equal(same, true, 'the input element was replaced');
            const v = await view(t.page);
            assert.equal(v.prompt, 'A new prompt');
            assert.deepEqual(
                [v.value, v.readOnly, v.feedback, v.checkHidden, v.againHidden, v.invalid],
                ['', false, '', false, true, null],
            );
            assert.equal(v.documentActive, 'outside');
            assert.equal(await traffic(t.page), before);
            assert.equal((await calls(t.page, 'writeState')).length, writes);
            await t.close();
        });

        it('L2: a moved element keeps its config and its host, and still writes', async () => {
            const t = await open(browser);
            await mount(t.page, { config: EARTH });
            await t.page.evaluate(() => {
                window.__el.remove();
                document.querySelector('main').append(window.__el);
            });
            await settle(t.page);
            assert.equal((await view(t.page)).prompt, EARTH.prompt);
            assert.equal(await t.page.evaluate(() => window.__olc.discoveries), 1);
            await judge(t.page, '41000', { retry: false });
            await settle(t.page);
            const writes = await calls(t.page, 'writeState');
            assert.equal(writes.length, 1);
            assert.equal(writes[0].aborted, false);
            assert.equal(
                await t.page.evaluate(() => window.__olc.writeSignals.at(-1).aborted),
                false,
            );
            await t.close();
        });

        it('L3: a removed element sends nothing, and removal at any point raises no error', async () => {
            const t = await open(browser);
            await mount(t.page, { config: EARTH });
            const before = await traffic(t.page);
            await t.page.evaluate(() => {
                const element = window.__el;
                element.remove();
                const root = element.shadowRoot;
                root.querySelector('input').value = '41000';
                [...root.querySelectorAll('button')]
                    .find((b) => b.textContent === 'Check answer')
                    .click();
            });
            await settle(t.page);
            assert.equal(await traffic(t.page), before);

            await t.page.evaluate(() => {
                const element = document.createElement('webnubs-estimate');
                element.config = { prompt: 'p', answer: 1, tolerance: 0 };
                document.querySelector('main').append(element);
                element.remove();
            });
            await host(t.page, { write: 'never' });
            await mount(t.page, { config: EARTH });
            await judge(t.page, '41000', { retry: false });
            await t.page.evaluate(() => window.__el.remove());
            await settle(t.page, 100);
            await t.close();
        });

        it('L4: properties set before the element upgrades are adopted', async () => {
            const t = await open(browser);
            await t.page.evaluate(async (config) => {
                const element = document.createElement('webnubs-estimate');
                element.config = config;
                element.contentLanguage = 'fr';
                element.contentInstanceId = 'ci-early';
                element.widgetId = 'w-early';
                document.querySelector('main').append(element);
                window.__el = element;
                await import('https://olc.test/standalone/register.js');
            }, EARTH);
            await settle(t.page);
            const v = await view(t.page);
            assert.equal(v.prompt, EARTH.prompt);
            assert.equal(v.promptLang, 'fr');
            await judge(t.page, '41000', { retry: false });
            await settle(t.page);
            const writes = await calls(t.page, 'writeState');
            assert.deepEqual(writes[0].scope, {
                contentInstanceId: 'ci-early',
                widgetId: 'w-early',
            });
            await t.close();
        });

        it('A1: host-pushed preferences are applied in place, with sane defaults', async () => {
            const t = await open(browser);
            await mount(t.page, { config: EARTH });
            const defaults = await t.page.evaluate(() => {
                const element = window.__el;
                const wrapper = element.shadowRoot.querySelector('[data-contrast]');
                return {
                    lang: element.contentLanguage,
                    motion: element.reducedMotion,
                    contrast: element.contrast,
                    dataContrast: wrapper?.dataset.contrast,
                    dataMotion: wrapper?.dataset.reducedMotion,
                    hostAttributes: element.getAttributeNames(),
                };
            });
            assert.deepEqual(defaults, {
                lang: '',
                motion: false,
                contrast: 'no-preference',
                dataContrast: 'no-preference',
                dataMotion: 'false',
                hostAttributes: [],
            });

            await t.page.locator('#outside').focus();
            const pushed = await t.page.evaluate(() => {
                const element = window.__el;
                const wrapper = () => element.shadowRoot.querySelector('[data-contrast]');
                const lang = () => {
                    const root = element.shadowRoot;
                    return [
                        root.getElementById('prompt').getAttribute('lang'),
                        root.getElementById('unit').getAttribute('lang'),
                    ];
                };
                const out = {};
                element.contentLanguage = 'fr';
                out.fr = lang();
                element.contentLanguage = '';
                out.none = lang();
                element.contrast = 'more';
                out.more = wrapper().dataset.contrast;
                element.contrast = 'loud';
                out.loud = [element.contrast, wrapper().dataset.contrast];
                element.reducedMotion = true;
                out.motion = wrapper().dataset.reducedMotion;
                out.active = document.activeElement?.id;
                return out;
            });
            assert.deepEqual(pushed, {
                fr: ['fr', 'fr'],
                none: [null, null],
                more: 'more',
                loud: ['no-preference', 'no-preference'],
                motion: 'true',
                active: 'outside',
            });
            await t.close();
        });

        it('A2: the widget never reads matchMedia or a lang outside its own root', async () => {
            const t = await open(browser, { init: installEnvironmentSpy });
            await t.page.evaluate(() => Object.assign(window.__spy, { matchMedia: 0, lang: 0 }));
            await mount(t.page, {
                config: EARTH,
                props: { contentLanguage: 'fr', contrast: 'more' },
            });
            await judge(t.page, 'abc', { retry: false });
            await judge(t.page, '41000');
            await t.page.evaluate(() => {
                window.__el.reducedMotion = true;
                window.__el.config = { prompt: 'again', answer: 1, tolerance: 0 };
                window.__el.focus();
            });
            await settle(t.page);
            assert.deepEqual(await t.page.evaluate(() => window.__spy), { matchMedia: 0, lang: 0 });
            await t.close();
        });

        it('A3: no live region, and every IDREF resolves inside the widget', async () => {
            const t = await open(browser);
            const states = [];
            await mount(t.page);
            states.push(['no config', await audit(t.page)]);
            await t.page.evaluate(() => (window.__el.config = { prompt: 1 }));
            states.push(['invalid config', await audit(t.page)]);
            await host(t.page, { write: 'fail' });
            await mount(t.page, { config: EARTH });
            states.push(['initial', await audit(t.page)]);
            await judge(t.page, 'abc', { retry: false });
            states.push(['validation note', await audit(t.page)]);
            await judge(t.page, '41000', { retry: false });
            await settle(t.page);
            states.push(['judged with not-saved note', await audit(t.page)]);
            for (const [state, problems] of states) assert.deepEqual(problems, [], state);

            const refused = await open(browser);
            await host(refused.page, { version: '1.0.0' });
            await mount(refused.page, { config: EARTH });
            assert.deepEqual(await audit(refused.page), [], 'refusal notice');
            await refused.close();
            await t.close();
        });

        it('X1: axe finds no violation in the states the suite walker cannot reach', async () => {
            const t = await open(browser);
            const results = [];
            const analyse = async (state) => {
                const observation = await analyseRaw(t.page);
                results.push({
                    state,
                    violations: observation.violations,
                    passed: observation.passedNodes,
                    rules: observation.violatingRules,
                });
            };
            await host(t.page, { write: 'fail' });
            await mount(t.page, { config: EARTH });
            await analyse('configured initial');
            await judge(t.page, 'abc', { retry: false });
            await analyse('validation note');
            await judge(t.page, '41000', { retry: false });
            await settle(t.page);
            await analyse('correct, with the not-saved note');
            await t.page
                .locator('webnubs-estimate')
                .getByRole('button', { name: 'Try again' })
                .click();
            await host(t.page, { write: 'ok' });
            await judge(t.page, '50000', { retry: false });
            await settle(t.page);
            await analyse('try again, then incorrect');
            await t.page.evaluate(() => (window.__el.contrast = 'more'));
            await analyse('contrast more');
            for (const r of results) {
                assert.equal(r.violations, 0, `${r.state}: ${JSON.stringify(r.rules)}`);
                assert.ok(r.passed > 0, `${r.state}: axe inspected nothing`);
            }
            assert.equal(results.length, 5);
            await t.close();
        });
    });
}
