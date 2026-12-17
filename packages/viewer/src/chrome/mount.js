// One mount point: a skeleton, a widget, or a refusal — and never two of them at once.
//
// This is UI-SPEC's E9 row as code. Five states are named there and all five are
// reachable here, which is the difference between a state a design document lists and a
// state a viewer has:
//
//   loading   A skeleton AT THE WIDGET'S OWN PLACE IN THE FLOW, marked busy (M-1).
//             Never a page-level spinner: one page-level spinner for six widgets means
//             the fifth widget's slow origin hides the four that already arrived.
//   default   The element, created under the host-derived tag name, handed its
//             configuration, and appended.
//   error     The refusal from the Copywriting Contract, naming the pinned URL and
//             nothing else (M-2, LIFECYCLE-026).
//   partial   Not a state of a mount point at all — it is a state of the STACK, and
//             `createWidgetStack` below is what reports it. One widget failing integrity
//             does not block the others (M-3), which is true here because each mount
//             point awaits its own resolution and shares nothing but the cache.
//   empty     Content declaring zero widgets. Also a stack-level fact, and asserted as a
//             state rather than left as the absence of a branch.
//
// ── EVERY SURFACE IS BUILT AS DOM ──
//
// `packages/eslint-config`'s `BANNED_FORMS` closes every markup-parsing entry point
// repo-wide and the ban binds the viewer's own chrome exactly as it binds a learner's
// content. Building a refusal notice out of a markup string would mean running a second
// parser in order to say that something was refused to run. The styles arrive from
// `./chrome.css.js` as a string on a style element's text content, which is a text
// assignment and not a parse.
//
// ── WHAT THE ERROR SURFACE MAY CARRY, AND WHAT IT MAY NOT ──
//
// The pinned URL, and after that nothing. LIFECYCLE-026 rules out a stack, an internal
// path, and module internals; `WidgetIntegrityError` was built in `../integrity.js` to
// carry exactly `pinnedUrl`, `expected` and `actual` for that reason, and only the first
// of the three reaches a learner. Copywriting C-1 supplies the rest: a hash mismatch is a
// packaging or delivery fault and the copy says so, in the second person, and names who
// to tell. A learner did not cause this and must not be told they might have.

import { adoptChromeStyles } from './chrome.css.js';
import { resolveElement } from '../register.js';
import VIEWER_EN from '../i18n/en.json' with { type: 'json' };
import { applyPreferences, preferencesForElement } from './preferences.js';

/**
 * The viewer's own chrome catalog, in English.
 *
 * FOUR CATALOGS EXIST ACROSS THIS PROJECT AND CONFLATING ANY TWO PRODUCES A SURFACE HALF
 * IN ONE LANGUAGE (UI-SPEC Copywriting). A widget's strings come from the widget bundle's
 * catalog; these are the viewer's own. The studio's pair are a third and a fourth and
 * neither is reachable from here.
 *
 * Flat and string-keyed, which is the shape `packages/studio-editor/src/i18n/chrome-en.js`
 * uses and the shape every translation tool already ingests. Braces are placeholders and
 * they are filled positionally into DOM rather than into a string, so a translator may
 * move `{pinnedUrl}` anywhere in the sentence — including to the front, which several
 * languages require — without the viewer having to know where it landed.
 *
 * ── THE KEYS ARE SLASH-SEPARATED, AND THE STUDIO'S ARE DOTTED. THAT IS DELIBERATE ──
 *
 * A dotted key is the studio's shape and it is the right shape there. It is the wrong
 * shape HERE, and the reason is INTEGRITY-010 rather than taste:
 * `test/no-hardcoded-origin.test.js` scans every file under `packages/viewer/src` — code
 * and comments alike — for an origin written into implementation source, and one of the
 * three things it reports is a QUOTED STRING OF DOT-SEPARATED LOWERCASE LABELS. A dotted
 * catalog key is exactly that shape, and so is a bare hostname. The two are not
 * distinguishable by any rule a scanner could apply, because there is no structural
 * difference between them — which is also why this paragraph names neither by example.
 *
 * Which leaves two ways out, and only one of them is honest. Loosening the scanner to
 * admit dotted keys would mean carving an exemption into the check that stops an origin
 * literal reaching a mirror-less deployment — trading a real guarantee for a punctuation
 * preference, in a package whose entire subject is not trusting things it has not
 * checked. Choosing a key production that cannot be confused with a host costs a
 * divergence from a sibling package and nothing else. A slash-separated key is already a
 * namespace shape several catalog formats use, and the scanner's `bare-hostname` pattern
 * cannot match it.
 *
 * SO: NO DOTTED STRING LITERALS IN VIEWER SOURCE. When an earlier change moves this table into
 * `src/i18n/` the constraint moves with it, because that directory is under `src/` and is
 * scanned too.
 *
 * IT NOW LIVES IN `../i18n/en.json`, WHICH IS WHERE THE EARLIER CHANGE'S HEADER SAID IT WOULD MOVE.
 * This binding is the same table under the name the mount tests already use, kept so a
 * catalog gaining a second chrome surface does not become two catalogs. The mount keys
 * carry the same slash-separated production for the same reason, and the constraint
 * moved with the table: `src/i18n/` is under `src/` and is scanned too.
 *
 * The four mount keys are transcribed from UI-SPEC's Copywriting Contract without edit.
 * `viewer/mount/error/*` names the fault as packaging or delivery, which is C-1 — the
 * learner did not do this and the copy must not leave room for them to think they did.
 * `viewer/mount/version/*` is the same surface in its own words and mentions no version
 * NUMBER, because C-2 puts the consequence in front of the learner and the cause in the
 * console.
 *
 * A `strings` argument remains the seam: an embedder supplies a localised table and
 * nothing in this file changes.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const VIEWER_CHROME_EN = Object.freeze({ ...VIEWER_EN });

/** The mount-point states, in the vocabulary UI-SPEC's E9 row uses. */
const IDLE = 'idle';
const LOADING = 'loading';
const READY = 'ready';
const ERROR = 'error';

/**
 * Append a catalog string to a parent as DOM, substituting `{name}` placeholders.
 *
 * The pinned URL gets its own element so the stylesheet can make it break rather than
 * scroll; every other placeholder becomes a plain text node. Nothing here concatenates a
 * string that is later parsed — the sentence is assembled out of nodes, which is why a
 * URL containing angle brackets is a URL containing angle brackets.
 *
 * @param {Element} parent
 * @param {string} template
 * @param {Record<string, string>} values
 * @param {Document} ownerDocument
 * @returns {void}
 */
function appendFilled(parent, template, values, ownerDocument) {
  for (const part of String(template).split(/(\{[A-Za-z0-9_]+\})/g)) {
    if (part === '') continue;

    const placeholder = /^\{([A-Za-z0-9_]+)\}$/.exec(part);
    const name = placeholder?.[1];

    // An unfilled placeholder is rendered verbatim rather than blanked. A sentence with
    // a visible `{pinnedUrl}` in it is a bug somebody reports; a sentence with a silent
    // gap where the URL should be is a bug nobody notices.
    if (name === undefined || !Object.hasOwn(values, name)) {
      parent.append(ownerDocument.createTextNode(part));
      continue;
    }

    if (name === 'pinnedUrl') {
      const span = ownerDocument.createElement('span');
      span.className = 'wn-mount__url';
      span.textContent = values[name];
      parent.append(span);
      continue;
    }

    parent.append(ownerDocument.createTextNode(values[name]));
  }
}

/**
 * The default resolution: this viewer's own registration cache.
 *
 * A parameter rather than a hard edge, so a test can drive every mount-point state
 * without a network — but the DEFAULT is the real thing, which is what stops this file
 * from being a shape that only ever runs against a fake.
 *
 * @param {{module: {url: string, integrity: string}}} ref
 * @returns {Promise<string>}
 */
const resolveThroughRegistry = (ref) => resolveElement(ref.module.url, ref.module.integrity);

/**
 * The default preference source: the environment the element itself belongs to, read at
 * push time.
 *
 * A parameter rather than a hard edge, for the reason `resolveThroughRegistry` gives
 * above — a test can drive the push with a known environment without emulating one — but
 * the DEFAULT is the real thing, which is what stops this seam from being a shape that
 * only ever runs against a fake. A mount point nobody configured still reads the platform.
 *
 * The viewer supplies its own provider so that every element on a page answers from one
 * held reading; see `createViewer`.
 *
 * @param {Element} element
 * @returns {{contentLanguage: string, reducedMotion: boolean, contrast: string}}
 */
const preferencesFromTheElement = (element) => preferencesForElement(element);

/**
 * Build a mount point inside `container`.
 *
 * @param {{
 *   container: Element,
 *   ref: {widgetId?: string, module: {url: string, integrity: string}, config?: unknown, configVersion?: number},
 *   resolve?: (ref: object) => Promise<string>,
 *   preferences?: (element: Element) => {contentLanguage: string, reducedMotion: boolean, contrast: string},
 *   push?: (element: Element, ref: object) => void,
 *   strings?: Readonly<Record<string, string>>,
 *   knownConfigVersion?: number,
 *   live?: () => boolean,
 * }} options
 * @returns {{mount: () => Promise<string>, state: () => string}}
 */
export function createMountPoint({
  container,
  ref,
  resolve = resolveThroughRegistry,
  preferences = preferencesFromTheElement,
  /**
   * Host values that are not the three preferences, written in the same window and for the
   * same reason.
   *
   * A NO-OP BY DEFAULT AND NEVER A GUESS. A mount point nobody configured pushes nothing
   * beyond `config`, the state key and the preferences, which is exactly what every mount
   * point did before this parameter existed. What the viewer supplies through it is a
   * container's own structure and its aggregate — values only the host can know, delivered
   * as properties on `applyPreferences`'s shape because two mechanisms for one specification
   * shape is what CONTAINER-016's rationale warns against.
   *
   * CALLED BEFORE `append`, WITH THE PREFERENCES AND NOT AFTER THEM. The window is
   * LIFECYCLE-023's: the widget reads what it was handed during its own connection, so a
   * value pushed after the element is in the document is a value the first render ignored —
   * and the first render is the one the learner sees.
   */
  push = () => {},
  strings = VIEWER_CHROME_EN,
  knownConfigVersion,
  /**
   * Whether the viewer that owns this point still owns the page. Asked once the module has
   * arrived, because that wait is the one a teardown lands in: a viewer destroyed mid-boot
   * has removed this point's box, and building a widget into it would do work for a page
   * that no longer has a host. Always true for a point nobody configured.
   */
  live = () => true,
}) {
  const ownerDocument = container.ownerDocument ?? globalThis.document;
  let current = IDLE;

  container.classList.add('wn-mount');

  /** Remove whatever this mount point last rendered. The three states are exclusive. */
  function clear() {
    while (container.firstChild) container.firstChild.remove();
  }

  function renderSkeleton() {
    clear();
    const skeleton = ownerDocument.createElement('div');
    skeleton.className = 'wn-mount__skeleton';
    // Hidden from assistive technology, and busy is on the CONTAINER rather than here.
    // A skeleton is a placeholder with no content to read; announcing an empty box six
    // times is the audible form of the page-level spinner M-1 rules out.
    skeleton.setAttribute('aria-hidden', 'true');
    container.setAttribute('aria-busy', 'true');
    container.append(skeleton);
  }

  /**
   * Render the refusal.
   *
   * DELIBERATELY NOT `role="alert"`, AND THE REASON IS THE SAME AS M-4'S. An alert
   * interrupts whatever is being read, and a page whose CDN is misconfigured has six
   * mount points that would each interrupt in turn. The notice is text in the flow at
   * the widget's own place, which is where a learner looking for the missing activity
   * will arrive, and the viewer does not narrate its own construction.
   *
   * @param {{headingKey: string, bodyKey: string, pinnedUrl?: string}} copy
   */
  function renderNotice({ headingKey, bodyKey, pinnedUrl, causeKey }) {
    clear();
    container.removeAttribute('aria-busy');

    const notice = ownerDocument.createElement('div');
    notice.className = 'wn-mount__notice';

    const heading = ownerDocument.createElement('p');
    heading.className = 'wn-mount__notice-heading';
    heading.textContent = strings[headingKey] ?? headingKey;
    notice.append(heading);

    const body = ownerDocument.createElement('p');
    body.className = 'wn-mount__notice-body';
    appendFilled(
      body,
      strings[bodyKey] ?? bodyKey,
      pinnedUrl === undefined ? {} : { pinnedUrl },
      ownerDocument,
    );
    notice.append(body);

    if (causeKey !== undefined) {
      const cause = ownerDocument.createElement('p');
      cause.className = 'wn-mount__notice-cause';
      cause.textContent = strings[causeKey];
      notice.append(cause);
    }

    container.append(notice);
  }

  /**
   * The refusal that happens BEFORE any bytes are fetched: content this viewer cannot
   * interpret.
   *
   * ── WHY THIS EXISTS AND WHY IT REFUSES RATHER THAN RENDERING OPTIMISTICALLY ──
   *
   * The open question is what the viewer does with content authored at a config-schema
   * version it does not know, and the earlier design work had already settled it. THERE IS
   * AN ANSWER: the migration runner lives in the studio and the viewer does not carry it at
   * all; and a
   * render-time version mismatch is unreachable by construction, because re-pointing a
   * pinned module is a studio operation that migrates and re-publishes as one transaction
   * — and that the viewer therefore treats a mismatch as invalid content under
   * ENVELOPE-005 and refuses, honestly, because it now genuinely indicates tampering or a
   * broken tool rather than a sleeping author.
   *
   * So this refuses. It does NOT reach for `@webnubs/migrate` to repair anything, and it
   * could not: `viewer-must-not-import-migrate` in `.dependency-cruiser.cjs` forbids the
   * edge, which is what makes "migration code does not reach a learner's browser" a
   * property of the module graph rather than a claim about how fast a chain runs.
   *
   * Two checks, and they are different in kind. The SHAPE check always runs:
   * `configVersion` is required on every widget entry from the start (D-01, D-02,
   * ENVELOPE-029), so an entry without one is malformed content rather than old content.
   * The COMPARISON runs only when the caller has said which version this viewer knows —
   * that fact belongs to the resolved widget and arrives from an earlier change, not from a guess made
   * here. When it is absent no comparison is invented, and that is stated rather than left
   * for a reader to discover as a silent pass.
   *
   * @returns {{headingKey: string, bodyKey: string} | undefined}
   */
  function checkConfigVersion() {
    const version = ref?.configVersion;
    const malformed = !Number.isInteger(version) || /** @type {number} */ (version) < 1;

    if (malformed || (Number.isInteger(knownConfigVersion) && version !== knownConfigVersion)) {
      // The numbers go to the console, never to the learner (Copywriting C-2). An
      // operator can act on "declared 3, this viewer knows 2"; a learner cannot.
      console.error(
        'WebNubs viewer: refusing to render a widget entry whose configVersion this viewer ' +
          'cannot interpret. Declared:',
        version,
        '· known:',
        knownConfigVersion,
        '· module:',
        ref?.module?.url,
      );
      return {
        headingKey: 'viewer/mount/version/heading',
        bodyKey: 'viewer/mount/version/body',
      };
    }

    return undefined;
  }

  /**
   * The cause line's key, or none.
   *
   * The cause line belongs to the author catalog: a catalog without cause sentences (the
   * learner default, or a host's own) gets none. Only `error.code` is read, and only to name a
   * key in this catalog; the sentence is the catalog's, never the error's words. `Object.hasOwn`
   * for the reason `noticeCopyFor` gives, so a code such as `constructor` names nothing.
   *
   * @param {unknown} error
   * @returns {string | undefined}
   */
  function causeKeyFor(error) {
    const code = /** @type {any} */ (error)?.code;
    const named = typeof code === 'string' ? `viewer/mount/cause/${code}` : undefined;
    if (named !== undefined && Object.hasOwn(strings, named)) return named;
    return Object.hasOwn(strings, 'viewer/mount/cause/other') ? 'viewer/mount/cause/other' : undefined;
  }

  /**
   * Which two catalog keys a refusal renders.
   *
   * ── WHY A REFUSAL MAY NAME ITS OWN COPY, AND WHY THAT IS NOT A NEW SURFACE ──
   *
   * The default is the integrity refusal above and it stays the default: one surface, one
   * treatment, one placement, whatever went wrong with the bytes. But a STRUCTURAL refusal
   * (`../container-plan.js`, UI-SPEC CW-8) is not about the bytes at all — no module was
   * fetched, there is no pinned URL to name, and the copy that names one would tell a
   * learner to ask an administrator to reinstall a widget that is installed and fine. The
   * fault is in the content, and the sentence has to say so.
   *
   * SO THE ERROR NAMES ITS COPY AND THIS FUNCTION VALIDATES THE NAMING, rather than this
   * file importing the error class and branching on `instanceof`. Two reasons. An import
   * would point the chrome layer at the planning layer for one boolean, and the next
   * refusal kind would add a second import and a second branch. And the validation is the
   * stronger half: BOTH keys must be own keys of the strings table in hand, so a refusal
   * naming a key this deployment's catalog does not carry falls back to the surface that is
   * always populated rather than rendering a raw key at a learner. `Object.hasOwn` and not
   * `in`, because a key that resolved off `Object.prototype` would be a lookup answered by
   * something nobody put there.
   *
   * NOTHING FROM THE ERROR IS RENDERED — not its message, not its `detail`, not its code.
   * Only key names are read (the two named copy keys, and the code that `causeKeyFor` turns
   * into a key), and only to look strings up in this viewer's own catalog. That is what makes LIFECYCLE-026's guarantee an absence of a path rather than
   * a filter somebody has to keep correct.
   *
   * @param {unknown} error
   * @returns {{headingKey: string, bodyKey: string, pinnedUrl?: string, causeKey?: string}}
   */
  function noticeCopyFor(error) {
    const named = /** @type {any} */ (error)?.noticeCopy;

    if (
      named !== null &&
      typeof named === 'object' &&
      typeof named.headingKey === 'string' &&
      typeof named.bodyKey === 'string' &&
      Object.hasOwn(strings, named.headingKey) &&
      Object.hasOwn(strings, named.bodyKey)
    ) {
      // No `pinnedUrl`: a refusal that named its own copy is a refusal about something other
      // than a module, and a URL substituted into a sentence with nowhere to put it is at
      // best invisible and at worst the leak this whole split exists to prevent.
      return { headingKey: named.headingKey, bodyKey: named.bodyKey };
    }

    return {
      headingKey: 'viewer/mount/error/heading',
      bodyKey: 'viewer/mount/error/body',
      pinnedUrl: ref?.module?.url ?? '',
      causeKey: causeKeyFor(error),
    };
  }

  return {
    state: () => current,

    /**
     * Resolve this mount point's module and render whichever of the three states the
     * outcome names. Idempotent: a second call returns the state the first reached.
     *
     * IT DOES NOT REJECT. A mount point that threw would make one widget's refusal the
     * caller's problem, and a caller that forgot a `catch` would turn one bad module into
     * a dead page — which is precisely the coupling M-3 forbids. The failure is rendered
     * where it happened and reported as a state.
     *
     * @returns {Promise<string>}
     */
    async mount() {
      if (current !== IDLE) return current;

      const versionRefusal = checkConfigVersion();
      if (versionRefusal) {
        renderNotice(versionRefusal);
        current = ERROR;
        return current;
      }

      renderSkeleton();
      current = LOADING;

      try {
        const tagName = await resolve(ref);
        if (!live()) return current;
        const element = ownerDocument.createElement(tagName);

        // The widget's own inert JSON, handed over as a property (ENVELOPE-018/019). A
        // property rather than an attribute because `config` is a JSON value and an
        // attribute is a string — serialising it would put a parse back on the path the
        // whole content model exists to keep parse-free.
        if (ref.config !== undefined) {
          /** @type {any} */ (element).config = ref.config;
        }

        // ── THE STATE KEY AND THE LEARNER'S PREFERENCES, SET BEFORE THE ELEMENT IS
        // ── CONNECTED
        //
        // `LIFECYCLE-023` makes these properties a host sets before the widget first
        // renders, and here that is not a nicety: the widget reads its own state during
        // its connection, so a scope pushed afterwards is a scope pushed too late.
        // Assigned before `append`, alongside `config`, for that reason.
        //
        // BOTH HALVES OR NEITHER IS THE POINT (`06-state.md`). A widget-only key makes
        // one learner's answer on a copied page appear on every copy of it; a
        // document-only key gives every widget on this page one record. Leaving both
        // empty — which is what a host that never set them does — produces the second
        // failure AND makes every widget's own diagnostics name an empty widget.
        //
        // THE HOST STILL DERIVES ITS OWN SCOPE AND STILL IGNORES THE ARGUMENT A WIDGET
        // PASSES BACK. These properties are what a widget shows a learner and writes into
        // its own reports; they are not the authority for a read or a write, because a
        // host that honoured a widget-supplied scope would let one widget reach another's
        // state. `host.js` is where that refusal lives and this changes nothing about it.
        if (ref.contentInstanceId !== undefined) {
          /** @type {any} */ (element).contentInstanceId = ref.contentInstanceId;
        }
        if (ref.widgetId !== undefined) {
          /** @type {any} */ (element).widgetId = ref.widgetId;
        }

        // ONE MORE REASON FOR THE SAME WINDOW, AND IT IS THE STRONGEST OF THEM.
        // `contentLanguage`, `reducedMotion` and `contrast` are A11Y-010's and A11Y-011's
        // properties, and A11Y-012 FORBIDS the widget from reading any of them for
        // itself: no media query in a widget stylesheet, no language sniffing, no
        // `matchMedia` inside a widget at all. That prohibition is what makes this
        // assignment load-bearing rather than a convenience — a widget the host does not
        // tell has no second way to find out, and a conformant widget will not go looking.
        //
        // So the push lands here, before `append`, alongside `config` and the state key.
        // A preference that arrives after connection is a preference the first render
        // ignored, and the first render is the one the learner sees.
        //
        // ALL THREE ARE SET IN EVERY BRANCH, INCLUDING THE NOT-PREFERRED ONE. A property
        // left undefined is a property the widget's own default answers, which is the
        // same failure wearing a subtler shape: pushing only the preferred state would
        // look like a working implementation and would leave half the decision in the
        // wrong place. `applyPreferences` is written to make that unconditional.
        applyPreferences(element, preferences(element));

        // The same window, for the values only this host knows. See the `push` parameter.
        push(element, ref);

        clear();
        container.removeAttribute('aria-busy');
        container.append(element);
        current = READY;
      } catch (error) {
        // Every refusal renders the same surface, whatever its code. The learner-facing
        // distinction between a mismatched hash, an unreachable origin and a module whose
        // exports are wrong is nil — all three mean the activity is not here and an
        // administrator has to fix it — and inventing three copies would be three chances
        // to leak an internal.
        console.error('WebNubs viewer: a widget module was refused.', error);
        renderNotice(noticeCopyFor(error));
        current = ERROR;
      }

      return current;
    },
  };
}

/**
 * The viewer's one element in the root a host hands it, and the shadow root it owns.
 *
 * ── THE WHOLE OF THE VIEWER'S FOOTPRINT IN A HOST PAGE ──
 *
 * Everything the viewer renders — the stack, every mount box, every refusal, the page-level
 * notice and every widget element — lives inside this element's open shadow root. The host's
 * stylesheets cannot select any of it and the chrome's rules cannot reach the host's page;
 * the look is tuned from outside through the `--wn-*` tokens alone, which inherit across the
 * boundary. Beyond this element the viewer writes only the fallback live region (A11Y-004:
 * host-owned, in light DOM), the host-expected marker on `<html>` (`../marker.js`), and the
 * hashed widget tags in the page's custom element registry.
 *
 * A PLAIN `div` AND NOT A CUSTOM ELEMENT, so the viewer adds nothing to the page's registry
 * for its own chrome. `data-webnubs-viewer` is on the viewer's own element, for an inspector
 * and a test to find it; nothing is written onto `root` itself.
 *
 * OPEN, because axe cannot traverse a closed root (MODULE-020's reason applies to the host's
 * surface as much as to a widget's).
 *
 * @param {Element} root The node the host handed over.
 * @returns {{host: HTMLDivElement, shadowRoot: ShadowRoot, wrapper: HTMLDivElement}}
 */
export function createStackHost(root) {
  const ownerDocument = root.ownerDocument ?? globalThis.document;
  const host = /** @type {HTMLDivElement} */ (ownerDocument.createElement('div'));
  host.setAttribute('data-webnubs-viewer', '');
  const shadowRoot = host.attachShadow({ mode: 'open' });
  adoptChromeStyles(shadowRoot);
  const wrapper = /** @type {HTMLDivElement} */ (ownerDocument.createElement('div'));
  wrapper.className = 'wn-stack';
  shadowRoot.append(wrapper);
  root.append(host);
  return { host, shadowRoot, wrapper };
}

/**
 * The viewer's single-column stack of mount points.
 *
 * ── WHY `empty` NEEDS AN OWNER ──
 *
 * UI-SPEC's E9 row names `empty` — content declaring zero widgets — and requires that it
 * render the live region and nothing else: no spinner, no placeholder chrome, no reserved
 * space. A mount point cannot report that, because in the empty case there is no mount
 * point. Left to a `refs.length === 0` that simply never enters a loop, `empty` becomes
 * the absence of a branch, and the absence of a branch is not something a test can catch
 * regressing. So the stack names it.
 *
 * `partial` has the same shape of problem from the other direction: it is the state of a
 * page where one widget failed and the others did not (M-3), and no single mount point
 * can see it.
 *
 * The stack creates the mount containers and nothing else. It does NOT create the live
 * region — `../announce.js` owns exactly one per page and an earlier change places it — which is why
 * the empty viewer's assertion is about what the container holds beside it.
 *
 * @param {{
 *   container: Element,
 *   refs: Array<{widgetId?: string, module: {url: string, integrity: string}, config?: unknown, configVersion?: number}>,
 *   resolve?: (ref: object) => Promise<string>,
 *   preferences?: (element: Element) => {contentLanguage: string, reducedMotion: boolean, contrast: string},
 *   push?: (element: Element, ref: object) => void,
 *   strings?: Readonly<Record<string, string>>,
 *   knownConfigVersion?: number,
 * }} options
 * @returns {{mountAll: () => Promise<string>, state: () => string, points: Array<{mount: () => Promise<string>, state: () => string}>, pointBoxes: Array<Element>}}
 */
export function createWidgetStack({ container, refs, ...mountOptions }) {
  const ownerDocument = container.ownerDocument ?? globalThis.document;

  /**
   * The box each point renders into, index for index with `points`.
   *
   * RETURNED RATHER THAN LEFT TO BE RE-DISCOVERED. A caller that wanted these back had
   * exactly one way to get them — `container.querySelectorAll(':scope > .wn-mount')` — and
   * that query answers with whatever is in the DOM rather than with what this call created.
   * On a container a previous stack already used it returns the stale boxes FIRST, so an
   * index join against it registers every new entry against a dead element and registers no
   * new one at all. The boxes are created here; handing them back is the only join that
   * cannot be wrong.
   *
   * @type {Array<Element>}
   */
  const pointBoxes = [];

  const points = (refs ?? []).map((ref) => {
    const box = ownerDocument.createElement('div');
    container.append(box);
    pointBoxes.push(box);
    return createMountPoint({ container: box, ref, ...mountOptions });
  });

  /** @returns {string} */
  function state() {
    if (points.length === 0) return 'empty';

    const states = points.map((point) => point.state());
    if (states.every((value) => value === IDLE)) return IDLE;
    if (states.some((value) => value === LOADING || value === IDLE)) return LOADING;
    if (states.every((value) => value === READY)) return READY;
    if (states.every((value) => value === ERROR)) return ERROR;
    return 'partial';
  }

  return {
    points,
    pointBoxes,
    state,

    /**
     * Mount every widget, concurrently and independently.
     *
     * `Promise.all` over calls that never reject. Sequential mounting would make the
     * first slow origin the second widget's problem, and a rejecting `mount` would make
     * one refusal abort the batch — the two ways M-3 is lost without anybody deciding to
     * lose it.
     */
    async mountAll() {
      await Promise.all(points.map((point) => point.mount()));
      return state();
    },
  };
}
