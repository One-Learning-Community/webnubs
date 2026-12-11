// webnubs-estimate: One Learning Community's numeric-estimate widget for the Grout protocol.
//
// Vendor prefix `olc` (MODULE-012). This is not a webnubs- widget (MODULE-013).
//
// It extends HTMLElement directly (MODULE-002) and loads nothing: no framework, no package,
// no sibling file. It is hand-written ES2022 and ships exactly as it sits on disk, with no
// build and no transpile step.
//
// Declared externals (MODULE-009): none. This distribution expects the host to resolve no
// specifiers.
//
// Evaluating this module registers nothing (MODULE-010). Registration for a bare page lives
// in standalone/register.js (STANDALONE-008, STANDALONE-009).

/** The tag name this build suggests to a host (MODULE-011). Never depended on internally. */
export const suggestedTagName = 'webnubs-estimate';

/** The services this widget calls (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

const HOST_EVENT_TYPE = 'webnubs:host';
const PROTOCOL_REVISION = '0.4.0-draft';
const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);
const STATE_DEADLINE_MS = 5000;
const STATE_VERSION = 1;
const DISCARD_EVENT = 'webnubs-state-discarded';
const LOG_PREFIX = '[webnubs-estimate]';
const MAX_RESPONSE_LENGTH = 40;

const REVISION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/;
// Ordinary, no-break and narrow no-break spaces are accepted as grouping in every language.
const GROUPING_SPACES = Object.freeze([' ', '\u00a0', '\u202f']);
const FALLBACK_LANGUAGE = 'en';
// A stored response is shown, never re-graded: sign, digits, separators and spaces only.
const STORED_RESPONSE_PATTERN = /^[+-]?[^\p{L}\p{C}]*\d[^\p{L}\p{C}]*$/u;
const CONFIG_KEYS = Object.freeze(['prompt', 'answer', 'tolerance', 'unit']);
const CONTRAST_VALUES = Object.freeze(['no-preference', 'more', 'less', 'custom']);
const HOST_SET_PROPERTIES = Object.freeze([
    'config',
    'contentLanguage',
    'reducedMotion',
    'contrast',
    'contentInstanceId',
    'widgetId',
]);
const TRANSPORT_FAILURE = Object.freeze({ ok: false, code: 'transport' });

const TEXT = Object.freeze({
    noContent: 'This estimation activity has no content yet.',
    badSettings:
        "This estimation activity can't be shown because its settings aren't complete or valid. " +
        "This isn't a problem with your work. Please let your instructor or the site administrator know.",
    label: 'Your estimate',
    check: 'Check answer',
    retry: 'Try again',
    correct: 'Correct. Your estimate is within the accepted range.',
    incorrect: 'Not quite. Your estimate is outside the accepted range.',
    notSaved: 'This answer was not saved.',
});

// Colours are inherited, so contrast follows the page. No animation or transition anywhere.
const STYLES = `
  :host { display: block; }
  [hidden] { display: none !important; }
  .root { display: grid; gap: 0.75em; color: inherit; font: inherit; }
  p { margin: 0; }
  #prompt { white-space: pre-line; }
  form { display: grid; gap: 0.5em; justify-items: start; }
  .field, .actions { display: flex; flex-wrap: wrap; gap: 0.5em; align-items: center; }
  input, button { font: inherit; color: inherit; background: transparent; }
  input { border: 1px solid currentColor; border-radius: 0.25em; padding: 0.35em 0.5em; }
  button { border: 1px solid currentColor; border-radius: 0.25em; padding: 0.35em 0.9em; cursor: pointer; }
  input:focus-visible, button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  [data-contrast="more"] input, [data-contrast="more"] button { border-width: 2px; }
  [data-contrast="more"] input:focus-visible, [data-contrast="more"] button:focus-visible { outline-width: 3px; }
`;
// Nothing in STYLES moves, so reduced motion renders identically either way.

// ---------------------------------------------------------------------------------------------
// Host discovery and connection (CHANNEL-001..006), adapted from the protocol's vanilla fixture.
// ---------------------------------------------------------------------------------------------

/** @returns {{major: number, minor: number} | null} */
function parseRevision(revision) {
    if (typeof revision !== 'string') return null;
    const match = REVISION_PATTERN.exec(revision);
    if (match === null) return null;
    return { major: Number.parseInt(match[1], 10), minor: Number.parseInt(match[2], 10) };
}

/** CHANNEL-004: equal majors, host minor at least ours. Patch and pre-release never count. */
function isCompatible(hostRevision, widgetRevision) {
    const host = parseRevision(hostRevision);
    const widget = parseRevision(widgetRevision);
    if (host === null || widget === null) return false;
    return host.major === widget.major && host.minor >= widget.minor;
}

/**
 * Dispatch the discovery event and read the answer off it. Everything after the dispatch is
 * still synchronous, so "no host" is decided without a timer (STANDALONE-003, CHANNEL-002).
 */
function acquireHost(element, revision) {
    const detail = { version: null, connect: null };
    element.dispatchEvent(
        new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }),
    );

    if (typeof detail.connect !== 'function') return { kind: 'default' };
    // CHANNEL-005: refused, and never replaced by the default host.
    if (!isCompatible(detail.version, revision)) {
        return { kind: 'incompatible', hostRevision: detail.version };
    }
    return { kind: 'connect', connect: detail.connect, hostRevision: detail.version };
}

/**
 * The widget's own host for a bare page (STANDALONE-005..007). Every service resolves ok with
 * no effect; undeclared names throw (CHANNEL-010, CHANNEL-012). It pushes no preferences:
 * this widget never reads media queries or the document language (A11Y-012), so it keeps
 * its defaults.
 */
function createDefaultHost() {
    const services = {
        async readState() {
            return { ok: true, found: false, value: undefined };
        },
        async writeState() {
            return { ok: true };
        },
        recordEvent() {},
        announce() {},
    };

    return {
        version: PROTOCOL_REVISION,
        connect(request) {
            const { capabilities: declared = [], widgetName = 'This widget' } = request ?? {};
            const grant = {};
            for (const name of DECLARABLE) {
                grant[name] = declared.includes(name)
                    ? services[name]
                    : () => {
                          throw new Error(
                              `${widgetName} called the host service "${name}" without declaring it. ` +
                                  `Add "${name}" to the capabilities export of the widget's main module.`,
                          );
                      };
            }
            return Object.freeze(grant);
        },
    };
}

/** Resolves to default, host, incompatible or unavailable. Never rejects. */
async function connectHost(element, revision, widgetName) {
    const acquired = acquireHost(element, revision);

    if (acquired.kind === 'incompatible') {
        return {
            mode: 'incompatible',
            hostRevision: acquired.hostRevision,
            widgetRevision: revision,
        };
    }

    if (acquired.kind === 'default') {
        const host = createDefaultHost();
        return {
            mode: 'default',
            hostRevision: host.version,
            widgetRevision: revision,
            services: host.connect({ capabilities, widgetName }),
        };
    }

    try {
        const services = await acquired.connect({ capabilities, widgetName });
        return {
            mode: 'host',
            hostRevision: acquired.hostRevision,
            widgetRevision: revision,
            services,
        };
    } catch {
        // The thrown value is dropped: nothing from it may reach a learner's screen.
        return {
            mode: 'unavailable',
            hostRevision: acquired.hostRevision,
            widgetRevision: revision,
        };
    }
}

/** A host revision as text, without letting a hostile value throw out of the notice. */
function describeRevision(value) {
    if (typeof value === 'string') return value;
    try {
        return String(value);
    } catch {
        return 'an unreadable version';
    }
}

// ---------------------------------------------------------------------------------------------
// Config, parsing and judging.
// ---------------------------------------------------------------------------------------------

function isPlainObject(value) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

/** What is wrong with a config, for the author (LIFECYCLE-028): one problem per field. */
const PROBLEMS = Object.freeze({
    root: 'The settings must be an object with a prompt, an answer and a tolerance.',
    prompt: 'Write the question the learner estimates.',
    answer: 'Give the correct answer as a number.',
    tolerance: 'Give the tolerance as a number of zero or more.',
    unit: 'The unit must be text.',
    unknown: 'This setting is not one the estimation activity has.',
});

/**
 * Every problem with a config, `[]` when it is usable. The one rule set: `validateConfig` (the
 * render gate) and `checkConfig` (what a host asks) both read it, so they cannot disagree
 * (LIFECYCLE-030).
 */
function configProblems(value) {
    if (!isPlainObject(value)) return [{ pointer: '', message: PROBLEMS.root }];
    const problems = [];
    const { prompt, answer, tolerance, unit } = value;
    if (typeof prompt !== 'string' || prompt.trim() === '')
        problems.push({ pointer: '/prompt', message: PROBLEMS.prompt });
    if (typeof answer !== 'number' || !Number.isFinite(answer))
        problems.push({ pointer: '/answer', message: PROBLEMS.answer });
    if (typeof tolerance !== 'number' || !Number.isFinite(tolerance) || tolerance < 0) {
        problems.push({ pointer: '/tolerance', message: PROBLEMS.tolerance });
    }
    if (unit !== undefined && typeof unit !== 'string')
        problems.push({ pointer: '/unit', message: PROBLEMS.unit });
    for (const key of Object.keys(value)) {
        if (!CONFIG_KEYS.includes(key))
            problems.push({ pointer: `/${escapePointer(key)}`, message: PROBLEMS.unknown });
    }
    return problems;
}

/** One JSON Pointer reference token (RFC 6901). */
function escapePointer(token) {
    return token.replaceAll('~', '~0').replaceAll('/', '~1');
}

/** A validated copy of the config, or null when it is not valid. */
function validateConfig(value) {
    if (configProblems(value).length > 0) return null;
    const { prompt, answer, tolerance, unit } = value;
    return Object.freeze({ prompt, answer, tolerance, unit: (unit ?? '').trim() });
}

const separatorCache = new Map();

/**
 * The decimal and group separators for the host-supplied content language, from Intl. The tag
 * always comes from the `contentLanguage` property and is never left to the runtime default,
 * so no environment is read (A11Y-012). An empty or rejected tag falls back to English.
 */
function separatorsFor(language) {
    const tag = typeof language === 'string' && language !== '' ? language : FALLBACK_LANGUAGE;
    if (separatorCache.has(tag)) return separatorCache.get(tag);

    let format;
    try {
        format = new Intl.NumberFormat(tag);
    } catch {
        format = new Intl.NumberFormat(FALLBACK_LANGUAGE);
    }
    const parts = format.formatToParts(12345.6);
    const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.';
    const group = parts.find((part) => part.type === 'group')?.value ?? null;
    const groups = new Set(GROUPING_SPACES);
    if (group !== null && group !== decimal) groups.add(group);

    const separators = Object.freeze({ decimal, groups, example: format.format(3.5) });
    separatorCache.set(tag, separators);
    return separators;
}

/**
 * The learner's text as a number, or null, read with the content language's separators.
 *
 * Grouping must be well formed or the text is refused rather than guessed at. One separator
 * character throughout, a first group of 1-3 digits, middle groups of 2-3 (Indian grouping),
 * and a last group of exactly 3. So "40,075" is 40075 in English and "4 2" is not 42.
 * No exponent, and no second decimal separator.
 */
function parseEstimate(text, language) {
    if (typeof text !== 'string') return null;
    const candidate = text.trim();
    if (candidate === '' || candidate.length > MAX_RESPONSE_LENGTH) return null;

    const { decimal, groups } = separatorsFor(language);
    const sign = candidate[0] === '-' || candidate[0] === '+' ? candidate[0] : '';
    const pieces = candidate.slice(sign.length).split(decimal);
    if (pieces.length > 2) return null;

    const [whole, fraction = null] = pieces;
    if (fraction !== null && !/^\d+$/.test(fraction)) return null;

    let digits;
    if (whole === '') {
        if (fraction === null) return null;
        digits = '0';
    } else if (/^\d+$/.test(whole)) {
        digits = whole;
    } else {
        const runs = whole.split(/(\D)/);
        const numbers = runs.filter((_, index) => index % 2 === 0);
        const separators = runs.filter((_, index) => index % 2 === 1);
        if (!separators.every((mark) => mark === separators[0] && groups.has(mark))) return null;
        if (!/^\d{1,3}$/.test(numbers[0]) || !/^\d{3}$/.test(numbers.at(-1))) return null;
        if (!numbers.slice(1, -1).every((group) => /^\d{2,3}$/.test(group))) return null;
        digits = numbers.join('');
    }

    const value = Number(`${sign}${digits}${fraction === null ? '' : `.${fraction}`}`);
    if (!Number.isFinite(value)) return null;
    return value === 0 ? 0 : value;
}

/** The validation note, with an example written the way the content language writes it. */
function invalidText(language) {
    return `Enter a number, for example 42 or ${separatorsFor(language).example}.`;
}

/** Inclusive, with a relative epsilon so 0.3 ± 0.1 accepts 0.4. */
function isWithin(value, { answer, tolerance }) {
    const slack = 1e-9 * Math.max(1, Math.abs(answer), Math.abs(tolerance));
    return Math.abs(value - answer) <= tolerance + slack;
}

/**
 * Decode a stored record strictly: `{record}` or `{reason}`, never a repaired half (STATE-003..005).
 * Meaning comes from stateVersion alone, never from a schema or package version (STATE-002).
 */
function decodeState(value) {
    const uninterpretable = { reason: 'uninterpretable' };
    try {
        if (!isPlainObject(value) || !Number.isInteger(value.stateVersion)) return uninterpretable;
        if (value.stateVersion !== STATE_VERSION) return { reason: 'unknown-version' };

        const { payload } = value;
        if (!isPlainObject(payload)) return uninterpretable;
        const keys = Object.keys(payload);
        if (keys.length !== 2 || !keys.includes('response') || !keys.includes('judgement')) {
            return uninterpretable;
        }

        const { response, judgement } = payload;
        if (response === null && judgement === null) return { record: { response, judgement } };
        if (typeof response !== 'string' || response.length > MAX_RESPONSE_LENGTH) {
            return uninterpretable;
        }
        // Its separators belong to the language it was typed in, so its shape is checked, not
        // its parse; restore never re-grades it.
        if (!STORED_RESPONSE_PATTERN.test(response.trim())) return uninterpretable;
        if (judgement !== 'correct' && judgement !== 'incorrect') return uninterpretable;
        return { record: { response, judgement } };
    } catch {
        return uninterpretable;
    }
}

/** A service answer as a plain object, whatever the host handed back. */
function normaliseAnswer(answer) {
    try {
        if (answer === null || typeof answer !== 'object') return TRANSPORT_FAILURE;
        return { ok: answer.ok === true, found: answer.found === true, value: answer.value };
    } catch {
        return TRANSPORT_FAILURE;
    }
}

function make(tag, attributes = {}, text) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    if (text !== undefined) element.textContent = text;
    return element;
}

// ---------------------------------------------------------------------------------------------
// The element.
// ---------------------------------------------------------------------------------------------

export class WidgetClass extends HTMLElement {
    /**
     * This activity's verdict on a config, for a host to ask before publishing (LIFECYCLE-027):
     * `[]`, or `{pointer, message}` per problem. Static, synchronous, no document needed. The
     * messages are English; `options.locale` is accepted and, with one language, unused.
     */
    static checkConfig(config, options) {
        void options;
        return configProblems(config).map((problem) => ({ ...problem }));
    }

    #rawConfig = undefined;
    #config = null;
    #configState = 'none';
    #language = '';
    #reducedMotion = false;
    #contrast = 'no-preference';
    #connection = null;
    #discovered = false;
    #adopted = false;
    #refused = false;
    #lifetime = new AbortController();
    #pending = new Set();
    #sheet = null;
    #wrapper = null;
    #ui = null;
    #judged = null;
    #held = null;
    #interacted = false;
    #attemptStarted = false;
    #writeSerial = 0;

    constructor() {
        super();
        // Own fields only: no network, no state, no telemetry, no discovery (LIFECYCLE-001..004).
        // Open root, so accessibility tooling can reach inside (MODULE-020).
        this.attachShadow({ mode: 'open' });
    }

    // F-09: LIFECYCLE-008 names no property for config; the reference viewer sets `config`.
    get config() {
        return this.#rawConfig;
    }

    set config(value) {
        const replacing = this.#ui !== null;
        this.#rawConfig = value;
        this.#config = validateConfig(value);
        this.#configState =
            value === undefined ? 'none' : this.#config === null ? 'invalid' : 'valid';

        // LIFECYCLE-011: valid to valid updates in place and starts a fresh attempt, with no
        // telemetry, no state write and no focus move. Anything else rebuilds.
        if (replacing && this.#configState === 'valid') {
            this.#applyConfig();
            this.#resetAttempt();
            return;
        }
        this.#render();
    }

    // Host-pushed preferences (A11Y-010, A11Y-011). Never read from the environment (A11Y-012).
    get contentLanguage() {
        return this.#language;
    }

    set contentLanguage(value) {
        this.#language = typeof value === 'string' ? value : '';
        this.#applyPreferences();
    }

    get reducedMotion() {
        return this.#reducedMotion;
    }

    set reducedMotion(value) {
        this.#reducedMotion = value === true;
        this.#applyPreferences();
    }

    get contrast() {
        return this.#contrast;
    }

    set contrast(value) {
        this.#contrast = CONTRAST_VALUES.includes(value) ? value : 'no-preference';
        this.#applyPreferences();
    }

    /** Advisory: the viewer binds the real scope itself and ignores this one. */
    get stateScope() {
        const { contentInstanceId, widgetId } = this;
        return {
            contentInstanceId: typeof contentInstanceId === 'string' ? contentInstanceId : '',
            widgetId: typeof widgetId === 'string' ? widgetId : '',
        };
    }

    get #services() {
        return this.#connection?.services;
    }

    connectedCallback() {
        if (!this.#adopted) {
            this.#adopted = true;
            this.#adoptEarlyProperties();
        }
        if (this.#lifetime.signal.aborted) this.#lifetime = new AbortController();
        this.#render();

        // Discovery happens once per element, on its first connection (CHANNEL-006).
        if (this.#discovered) return;
        this.#discovered = true;

        connectHost(this, PROTOCOL_REVISION, this.localName).then((connection) => {
            this.#connection = connection;
            if (connection.services === undefined) {
                this.#refused = true;
                this.#render();
                return;
            }
            this.#restore();
        });
    }

    disconnectedCallback() {
        // Settles every pending state call. There are no document or window listeners and no
        // timers of our own, so nothing outside this subtree needs releasing (LIFECYCLE-014).
        this.#lifetime.abort();
    }

    /** FOCUS-001/002/005: no arguments, synchronous, true only if focus is now inside. */
    focus() {
        if (!this.isConnected || this.#ui === null) return false;
        const target = this.#judged === null ? this.#ui.input : this.#ui.again;
        target.focus();
        return this.shadowRoot.activeElement === target;
    }

    /** A property set before upgrade is an own property shadowing our accessor: re-route it. */
    #adoptEarlyProperties() {
        for (const name of HOST_SET_PROPERTIES) {
            if (!Object.hasOwn(this, name)) continue;
            const value = this[name];
            delete this[name];
            this[name] = value;
        }
    }

    // ------------------------------------------------------------------------------ rendering

    #adoptStyles() {
        if (this.#sheet === null) {
            this.#sheet = new CSSStyleSheet();
            this.#sheet.replaceSync(STYLES);
            this.shadowRoot.adoptedStyleSheets = [this.#sheet];
        }
    }

    #render() {
        this.#adoptStyles();

        if (this.#refused) {
            this.#showNotice(this.#refusalText());
            return;
        }
        if (this.#configState !== 'valid') {
            this.#showNotice(this.#configState === 'none' ? TEXT.noContent : TEXT.badSettings);
            return;
        }
        if (this.#ui === null) this.#buildInteractive();
        this.#applyConfig();

        if (this.#held !== null) {
            const { response, judgement } = this.#held;
            this.#held = null;
            if (!this.#interacted) this.#showJudged(response, judgement);
        }
    }

    #refusalText() {
        const { mode, hostRevision, widgetRevision } = this.#connection;
        const host = describeRevision(hostRevision);
        const explanation =
            mode === 'incompatible'
                ? `This page provides version ${host} of the interactive content protocol, ` +
                  `and this widget needs version ${widgetRevision}.`
                : `This page provides version ${host} of the interactive content protocol ` +
                  'but did not finish connecting to this widget.';
        return (
            `This interactive content cannot run here. ${explanation} ` +
            'Update the page or the widget so that the two agree.'
        );
    }

    #mountWrapper(...children) {
        const wrapper = make('div', { class: 'root', part: 'root' });
        wrapper.append(...children);
        this.#wrapper = wrapper;
        this.shadowRoot.replaceChildren(wrapper);
        return wrapper;
    }

    /** A single paragraph with no path, stack or diagnostic code. No control (LIFECYCLE-010). */
    #showNotice(text) {
        this.#ui = null;
        this.#judged = null;
        this.#mountWrapper(make('p', { part: 'notice' }, text));
        this.#applyPreferences();
    }

    /** Built once from elements and text, then updated in place so focus survives. */
    #buildInteractive() {
        const prompt = make('p', { id: 'prompt', part: 'prompt' });

        const form = make('form');
        form.noValidate = true;

        const label = make('label', { for: 'answer' }, TEXT.label);
        const input = make('input', {
            id: 'answer',
            type: 'text',
            inputmode: 'decimal',
            autocomplete: 'off',
            spellcheck: 'false',
            maxlength: String(MAX_RESPONSE_LENGTH),
        });
        const unit = make('span', { id: 'unit', part: 'unit' });
        const check = make('button', { type: 'submit' }, TEXT.check);
        const again = make('button', { type: 'button' }, TEXT.retry);
        again.hidden = true;

        const field = make('div', { class: 'field' });
        field.append(input, unit);
        const actions = make('div', { class: 'actions' });
        actions.append(check, again);
        form.append(label, field, actions);

        // No aria-live, no live role and no <output>: the host owns the live region (A11Y-005).
        const feedback = make('p', { id: 'feedback', part: 'feedback' });
        const note = make('p', { id: 'save-note', part: 'save-note' });
        note.hidden = true;

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            this.#check();
        });
        input.addEventListener('input', () => this.#onInput());
        again.addEventListener('click', () => this.#retry());

        this.#mountWrapper(prompt, form, feedback, note);
        this.#ui = { prompt, input, unit, check, again, feedback, note };
        this.#applyPreferences();
    }

    #applyConfig() {
        const { prompt, unit } = this.#ui;
        prompt.textContent = this.#config.prompt;
        unit.textContent = this.#config.unit;
        unit.hidden = this.#config.unit === '';
        this.#describe();
    }

    /** Language on the content only, never the chrome; the rest as data attributes inside. */
    #applyPreferences() {
        if (this.#wrapper !== null) {
            this.#wrapper.dataset.contrast = this.#contrast;
            this.#wrapper.dataset.reducedMotion = String(this.#reducedMotion);
        }
        if (this.#ui === null) return;
        for (const element of [this.#ui.prompt, this.#ui.unit]) {
            if (this.#language === '') element.removeAttribute('lang');
            else element.setAttribute('lang', this.#language);
        }
    }

    /** aria-describedby lists only local, non-empty elements (A11Y-001, A11Y-003). */
    #describe() {
        const { input, prompt, unit, feedback } = this.#ui;
        const ids = [prompt, unit, feedback]
            .filter((element) => !element.hidden && element.textContent !== '')
            .map((element) => element.id);
        if (ids.length === 0) input.removeAttribute('aria-describedby');
        else input.setAttribute('aria-describedby', ids.join(' '));
    }

    #setFeedback(text) {
        this.#ui.feedback.textContent = text;
        this.#describe();
    }

    #showSaveNote(failed) {
        const { note } = this.#ui;
        note.textContent = failed ? TEXT.notSaved : '';
        note.hidden = !failed;
    }

    // ---------------------------------------------------------------------------- interaction

    #onInput() {
        this.#interacted = true;
        const { input } = this.#ui;
        if (input.getAttribute('aria-invalid') === 'true') {
            input.removeAttribute('aria-invalid');
            this.#setFeedback('');
        }
        this.#ensureAttemptStarted();
    }

    #check() {
        if (this.#ui === null || this.#judged !== null) return;
        this.#interacted = true;
        const { input } = this.#ui;
        this.#ensureAttemptStarted();

        const value = parseEstimate(input.value, this.#language);
        if (value === null) {
            const note = invalidText(this.#language);
            input.setAttribute('aria-invalid', 'true');
            this.#setFeedback(note);
            this.#announce(note);
            return;
        }

        const judgement = isWithin(value, this.#config) ? 'correct' : 'incorrect';
        // The parsed number, never the raw text (TELEMETRY-022).
        this.#record({
            verb: 'item.responded',
            payload: { itemId: 'estimate', itemKind: 'numeric', response: value, judgement },
        });
        this.#record({
            verb: 'result.scored',
            payload: { score: judgement === 'correct' ? 1 : 0, complete: true },
        });

        const response = input.value.trim();
        this.#showJudged(response, judgement);
        this.#announce(this.#ui.feedback.textContent);
        // Learner-initiated, so FOCUS-006 does not apply.
        this.#ui.again.focus();
        this.#persist(response, judgement);
    }

    #showJudged(response, judgement) {
        const { input, check, again } = this.#ui;
        this.#judged = { response, judgement };
        input.value = response;
        input.readOnly = true;
        input.removeAttribute('aria-invalid');
        check.hidden = true;
        again.hidden = false;
        this.#setFeedback(judgement === 'correct' ? TEXT.correct : TEXT.incorrect);
    }

    #resetAttempt() {
        const { input, check, again } = this.#ui;
        this.#judged = null;
        this.#attemptStarted = false;
        this.#writeSerial += 1;
        input.value = '';
        input.readOnly = false;
        input.removeAttribute('aria-invalid');
        check.hidden = false;
        again.hidden = true;
        this.#showSaveNote(false);
        this.#setFeedback('');
    }

    /** A new attempt (the brief: "Try again starts a new attempt"). */
    #retry() {
        if (this.#ui === null) return;
        this.#interacted = true;
        this.#resetAttempt();
        this.#ui.input.focus();
        this.#ensureAttemptStarted();
    }

    // ------------------------------------------------------------------------------- state

    /**
     * Run one state call under a widget-owned deadline composed with the element's lifetime
     * (CHANNEL-014). Never rejects: the first of the answer, a failure, or the abort wins.
     */
    #settle(call) {
        const deadline = AbortSignal.timeout(STATE_DEADLINE_MS);
        const signal = AbortSignal.any([this.#lifetime.signal, deadline]);
        // Held until settled, so neither signal can be collected before it fires.
        const entry = { deadline, signal };
        this.#pending.add(entry);

        return new Promise((resolve) => {
            let settled = false;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                signal.removeEventListener('abort', onAbort);
                this.#pending.delete(entry);
                resolve(result);
            };
            const onAbort = () => {
                const timedOut = signal.reason?.name === 'TimeoutError';
                finish({ ok: false, code: timedOut ? 'timeout' : 'aborted' });
            };

            if (signal.aborted) {
                onAbort();
                return;
            }
            signal.addEventListener('abort', onAbort);

            let pending;
            try {
                pending = call(signal);
            } catch {
                finish(TRANSPORT_FAILURE);
                return;
            }
            Promise.resolve(pending).then(
                (answer) => finish(normaliseAnswer(answer)),
                () => finish(TRANSPORT_FAILURE),
            );
        });
    }

    /** Once, after the first successful connection. The UI never waits on it. */
    async #restore() {
        const services = this.#services;
        const answer = await this.#settle((signal) =>
            services.readState(this.stateScope, { signal }),
        );
        // Unsuccessful and not-found both mean no prior state (LIFECYCLE-019).
        if (answer.ok !== true || answer.found !== true) return;

        const decoded = decodeState(answer.value);
        if (decoded.reason !== undefined) {
            this.#reportDiscard(decoded.reason);
            return;
        }
        const { response, judgement } = decoded.record;
        if (response === null) return;
        // The learner's next check will overwrite it, so it is not adopted.
        if (this.#interacted) {
            this.#reportDiscard('superseded');
            return;
        }
        // The record is config-independent: restore shows what was judged and does not re-grade.
        if (this.#ui !== null) this.#showJudged(response, judgement);
        else this.#held = { response, judgement };
    }

    /**
     * STATE-006 / F-10: the closed service surface has no member to carry a discard, so it is
     * reported as the same DOM event the reference MCQ uses, plus one console line.
     */
    #reportDiscard(reason) {
        this.dispatchEvent(
            new CustomEvent(DISCARD_EVENT, { detail: { reason }, bubbles: true, composed: true }),
        );
        console.warn(
            `${LOG_PREFIX} Stored learner state was discarded (${reason}). ` +
                'The activity has started from a clean state.',
        );
    }

    /** After every valid check. Nothing ever claims saved (LIFECYCLE-020, STATE-019). */
    #persist(response, judgement) {
        const serial = ++this.#writeSerial;
        const services = this.#services;
        const value = { stateVersion: STATE_VERSION, payload: { response, judgement } };
        const settled =
            services === undefined || !this.isConnected
                ? Promise.resolve(TRANSPORT_FAILURE)
                : this.#settle((signal) => services.writeState(this.stateScope, value, { signal }));

        settled.then((result) => {
            if (serial !== this.#writeSerial || this.#judged === null || this.#ui === null) return;
            this.#showSaveNote(result.ok !== true);
        });
    }

    // ----------------------------------------------------------------------------- services

    /** attempt.started once per attempt, only once it can actually be sent (TELEMETRY-006/007). */
    #ensureAttemptStarted() {
        if (this.#attemptStarted) return;
        if (this.#record({ verb: 'attempt.started', payload: {} })) this.#attemptStarted = true;
    }

    /** Fire and forget, one argument, never while disconnected (LIFECYCLE-013, LIFECYCLE-021). */
    #record(event) {
        const services = this.#services;
        if (services === undefined || !this.isConnected) return false;
        try {
            services.recordEvent(event);
            return true;
        } catch {
            console.warn(`${LOG_PREFIX} The host refused a telemetry event.`);
            return false;
        }
    }

    /** Through the host's live region, never awaited (LIFECYCLE-022). */
    #announce(text) {
        const services = this.#services;
        if (services === undefined || !this.isConnected) return;
        try {
            services.announce(text);
        } catch {
            console.warn(`${LOG_PREFIX} The host refused an announcement.`);
        }
    }
}
