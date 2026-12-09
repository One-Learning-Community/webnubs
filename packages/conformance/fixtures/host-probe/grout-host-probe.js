// The instrument the host tier reads a host through.
//
// ── THIS FILE IMPORTS NOTHING, AND MUST NOT BE SPLIT ──
//
// A host may load a verified widget module from a `blob:` URL, whose opaque path no
// relative specifier resolves against. `./anything.js` 404s and the module fails to
// evaluate, with the refusal pointing at the page's CSP — the wrong suspect entirely.
// `test/host-probe-shape.test.js` asserts the no-import property over these bytes. The
// failure is easy to hit and the error points away from its cause, so the rule is written here.
//
// ── IT IS A WIDGET, NOT A TEST ──
//
// It behaves as an ordinary conformant widget: it dispatches the discovery event, connects,
// declares capabilities, calls the services it declared, and records what came back. It
// makes NO judgement — every verdict is computed in Node by the assertions, from the
// observations below. A probe that graded would be a second implementation of the rules,
// free to drift from the one the reporter prints.
//
// ── THE OBSERVATION SHAPE ──
//
// `{id, ok, detail}`. `ok: null` means "not observed" and becomes a cantTell, never a pass.
// Observations whose id is not a requirement identifier (the sweep, the floor offer, the
// keying read-back) carry raw measurements for an assertion to interpret; they are never
// reported as verdicts.

const record = (globalThis.__groutHostProbe = {
  case: null,
  caseFrom: null,
  done: false,
  error: null,
  observations: [],
});

const observe = (id, ok, detail) => record.observations.push({ id, ok, detail: String(detail) });

/**
 * The declarable service names.
 *
 * FOUR, NOT FIVE. This list used to carry `focus`, which is not a host service at all —
 * `focus()` is a method the HOST calls ON the widget (FOCUS-001), the opposite direction.
 * Both real implementations declare exactly these four, and with `focus` in the list the
 * probe failed CHANNEL-010 against a correct host for not granting a service that does not
 * exist, and tested CHANNEL-011's refusal by calling a name no host would ever grant —
 * which is to say it tested nothing.
 */
const DECLARABLE = ['readState', 'writeState', 'recordEvent', 'announce'];

/**
 * What this probe declares, which is deliberately NOT all four.
 *
 * `announce` is left undeclared so that CHANNEL-010 and CHANNEL-011 have something real to
 * refuse. A probe that declared everything could not observe a refusal at all, and the two
 * requirements that make capability attenuation observable would be permanently untestable.
 */
const DECLARED = ['readState', 'writeState', 'recordEvent'];

/** The failure codes CHANNEL-016 closes the set at. */
const FAILURE_CODES = ['timeout', 'aborted', 'refused', 'transport', 'payload', 'budget'];

/**
 * The size ladder the budget sweep walks, in characters.
 *
 * THE CEILING TRAVELS WITH THE MEASUREMENT rather than being restated in the assertion.
 * `state.js` prints "we swept up to N" in its cantTell, and a second copy of N in a file
 * edited for different reasons would eventually make that sentence a lie about how hard
 * the tier looked. The probe cannot import a shared constant — it imports nothing — so the
 * number is carried in the observation instead.
 */
const LADDER = [512, 1024, 2048, 4096, 8192, 16_384, 65_536, 262_144];

/** A payload of `characters` characters that encodes to `characters * bytesPerChar` bytes. */
function payloadOf(characters, bytesPerChar) {
  const unit = bytesPerChar === 1 ? 'a' : bytesPerChar === 2 ? 'é' : '€';
  return unit.repeat(characters);
}

/**
 * The size of a value AS THE HOST WILL MEASURE IT: encoded bytes of the serialised payload.
 *
 * THE PROBE USED TO LABEL ITS WRITES BY THE BLOB'S CHARACTER COUNT, which is not the thing
 * any requirement talks about. STATE-008 measures "the serialised payload as the adapter
 * will transmit it", and `{"blob":"…"}` adds eleven characters to whatever is inside it. So
 * a blob of 4096 characters is a 4107-byte payload, and the probe was reporting a host that
 * correctly refused 4107 bytes as one that had refused 4096 — failing STATE-010 against a
 * conformant host, for a floor it had not actually been offered.
 */
const sizeOf = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * A value whose SERIALISED size is exactly `bytes`, in the requested encoding.
 *
 * The wrapper's own characters are measured and subtracted, so the number the assertion
 * quotes is the number the host was actually handed.
 */
function payloadOfBytes(bytes, bytesPerChar) {
  const overhead = sizeOf({ blob: '' });
  const characters = Math.max(0, Math.floor((bytes - overhead) / bytesPerChar));
  return { blob: payloadOf(characters, bytesPerChar) };
}

/**
 * Call a granted service without letting a broken host end the run.
 *
 * THE NEGATIVE CONTROL FOUND THIS BEFORE IT FOUND ANYTHING ABOUT A HOST. A host that fails
 * to grant a declared service leaves `grant[name]` undefined; calling it throws a TypeError
 * that escapes the probe, sets `record.error`, and makes the tier report EVERY requirement
 * as undetermined. A host wrong in one way would have been reported as a host nothing could
 * be learned about — which is the worst available answer, because it looks like the tier's
 * fault rather than the host's.
 *
 * So every service call goes through here, and "the host did not grant this" becomes an
 * observation for CHANNEL-012 rather than the end of the sequence.
 *
 * @returns {{called: boolean, value: unknown, threw: string|null}}
 */
async function callService(grant, name, ...args) {
  if (typeof grant?.[name] !== 'function') {
    return { called: false, value: undefined, threw: null };
  }
  try {
    return { called: true, value: await grant[name](...args), threw: null };
  } catch (error) {
    return { called: true, value: undefined, threw: String((error && error.message) || error) };
  }
}

/**
 * The suggested tag name (MODULE-011), carrying a vendor prefix (MODULE-012).
 *
 * A HOST MAY RESOLVE IT TO SOMETHING ELSE and nothing here may depend on what it chose:
 * MODULE-019 forbids content, selectors and assertions from depending on a resolved tag
 * name. Nothing in this file reads its own tag name, and the tier locates the probe by the
 * global it publishes rather than by an element selector.
 */
export const suggestedTagName = 'grout-host-probe';

/**
 * The host services this widget declares.
 *
 * Exported so a host that reads a distribution's declaration can grant from it, and passed
 * to `connect()` below as well, because the specification puts the declaration on the
 * connect call and a host is not obliged to have read this.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent']);

export class WidgetClass extends HTMLElement {
  /**
   * The host's configuration, delivered as a PROPERTY (LIFECYCLE-008).
   *
   * THE CASE ARRIVES THIS WAY AND NOT AS AN ATTRIBUTE, WHICH WAS LEARNED FROM A REAL HOST.
   * The probe originally read a `case` attribute, which works when a host hand-writes the
   * element into a page — both fixture hosts do. It does NOT work when a conformant host
   * mounts the widget the way the specification describes: the host owns instantiation, so
   * the element connects before anything outside it can set an attribute, and every case
   * would silently run as the default. The attribute is kept as a fallback because a host
   * that hand-mounts is legitimate and this is the cheaper of the two paths for them.
   */
  set config(value) {
    this.#config = value;
    // A property set AFTER connection still has to reach the sequence. A host may assign
    // config before or after appending the element and the specification does not fix which,
    // so the run starts from whichever of the two happens last.
    this.#begin();
  }

  get config() {
    return this.#config;
  }

  #config = undefined;
  #started = false;

  /**
   * The learner-state scope, built from the identifiers the HOST set on this element.
   *
   * THE STATE SERVICES TAKE THIS AS THEIR FIRST ARGUMENT AND THE PROBE USED NOT TO PASS IT.
   * `readState(scope, options)` and `writeState(scope, value, options)` are the declared
   * shapes; calling `writeState(value)` puts the payload in the scope position and leaves
   * the value undefined, which a conformant host cannot serialise. Both fixture hosts
   * accepted the wrong shape because they were written to match this file — the same
   * cancellation that hid the self-registration defect, in a second place.
   *
   * ENVELOPE-011 is why the scope is a TUPLE and why both halves come from the host: the
   * content instance is the host's to supply (ENVELOPE-013 takes it from an enclosing
   * attempt where one exists), and a widget that invented either half would be keying its
   * own state.
   */
  get #scope() {
    return { contentInstanceId: this.contentInstanceId, widgetId: this.widgetId };
  }

  connectedCallback() {
    this.#begin();
  }

  #begin() {
    if (this.#started) return;
    if (!this.isConnected) return;
    this.#started = true;
    record.case = this.#config?.case ?? this.getAttribute('case') ?? 'channel';
    record.caseFrom =
      this.#config?.case !== undefined
        ? 'config property'
        : this.hasAttribute('case')
          ? 'attribute'
          : 'default';
    this.run().catch((error) => {
      record.error = String((error && error.stack) || error);
      record.done = true;
    });
  }

  /** Discovery, per CHANNEL-001/002: dispatch, then read the detail SYNCHRONOUSLY. */
  discover() {
    const detail = {};
    const event = new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true });
    this.dispatchEvent(event);
    // Read immediately. CHANNEL-002 requires both fields to be set BEFORE the dispatch
    // returns, so a host that fills them in a microtask is non-conformant and this read is
    // what catches it. Awaiting first would hide exactly that defect.
    // `detail.version` IS THE NAME BOTH REAL IMPLEMENTATIONS USE, and the specification does
    // not fix it. CHANNEL-002 says a host must set "the protocol revision it implements" on
    // the detail without naming the property, so a host and a widget can both conform and
    // fail to talk. This probe read `detail.revision` until a conformant host answered
    // `undefined` to it. `revision` is accepted as a fallback rather than dropped, because
    // the probe's job is to grade hosts rather than to win an argument about a name the
    // specification never settled — and the finding is recorded against the spec instead.
    const announced = detail.version ?? detail.revision;
    return {
      version: announced,
      connect: detail.connect,
      sawConnectSynchronously: typeof detail.connect === 'function',
      sawVersionSynchronously: typeof announced === 'string',
    };
  }

  async run() {
    const discovery = this.discover();
    observe(
      'CHANNEL-002',
      discovery.sawConnectSynchronously && discovery.sawVersionSynchronously,
      `version=${JSON.stringify(discovery.version)} connect=${typeof discovery.connect}`,
    );
    observe(
      'CHANNEL-003',
      /^\d+\.\d+/.test(String(discovery.version ?? '')),
      `The host announced ${JSON.stringify(discovery.version)}.`,
    );

    if (typeof discovery.connect !== 'function') {
      record.done = true;
      return;
    }

    const declared = [...DECLARED];
    const grant = await discovery.connect({ capabilities: declared });

    if (record.case === 'channel') await this.probeChannel(grant, declared);
    else if (record.case === 'state-budget') await this.probeStateBudget(grant);
    else await this.probeStateKeying(grant);
    record.done = true;
  }

  async probeChannel(grant, declared) {
    const names = Object.keys(grant ?? {});
    observe(
      'CHANNEL-010',
      DECLARABLE.every((name) => typeof grant?.[name] === 'function'),
      `The grant carries: ${names.join(', ') || '(nothing)'}.`,
    );
    observe(
      'CHANNEL-012',
      declared.every((name) => typeof grant?.[name] === 'function'),
      `Declared ${declared.join(', ')}; grant carries ${names.join(', ') || '(nothing)'}.`,
    );

    // CHANNEL-010's thrower and CHANNEL-011's wire refusal are different obligations. The
    // undeclared name must THROW in this realm; the host must ALSO refuse the call if it
    // somehow reaches the wire. Either shape counts as a refusal here; what fails is a host
    // that ANSWERS.
    const undeclared = await callService(grant, 'announce', 'probe');
    observe(
      'CHANNEL-011',
      undeclared.threw !== null ||
        !undeclared.called ||
        (typeof undeclared.value === 'object' && undeclared.value?.ok === false),
      `Calling the undeclared service "announce" produced: ` +
        `${undeclared.threw ?? JSON.stringify(undeclared.value)}`,
    );

    const controller = new AbortController();
    const withSignal = await callService(grant, 'readState', this.#scope, {
      signal: controller.signal,
    });
    observe(
      'CHANNEL-013',
      withSignal.called ? withSignal.threw === null && withSignal.value !== undefined : null,
      withSignal.called
        ? withSignal.threw === null
          ? `readState with an AbortSignal returned: ${JSON.stringify(withSignal.value)}`
          : `readState with an AbortSignal threw: ${withSignal.threw}`
        : 'readState was not granted, so the options argument could not be tested.',
    );

    // Only services the host actually granted are exercised here. One it did NOT grant is
    // CHANNEL-012's finding, already recorded above; counting it again as a throw would
    // report one defect twice under two identifiers.
    let anyThrew = null;
    let anyCalled = false;
    for (const name of declared) {
      const outcome =
        name === 'writeState'
          ? await callService(grant, name, this.#scope, { probe: 1 })
          : name === 'readState'
            ? await callService(grant, name, this.#scope)
            : await callService(grant, name, name === 'announce' ? 'probe' : { verb: 'probe' });
      if (!outcome.called) continue;
      anyCalled = true;
      if (outcome.threw !== null) {
        anyThrew = `${name}: ${outcome.threw}`;
        break;
      }
    }
    observe(
      'CHANNEL-015',
      anyCalled ? anyThrew === null : null,
      anyThrew ?? (anyCalled ? 'No granted service threw or rejected.' : 'No service was granted.'),
    );

    const tooLarge = await callService(grant, 'writeState', this.#scope, {
      blob: payloadOf(2_000_000, 1),
    });
    const answer = tooLarge.value;
    const code = answer && answer.ok === false ? answer.code : null;
    observe(
      'CHANNEL-016',
      tooLarge.called
        ? tooLarge.threw === null && (answer?.ok !== false || FAILURE_CODES.includes(code))
        : null,
      tooLarge.called
        ? `A two-million-character write answered: ${tooLarge.threw ?? JSON.stringify(answer)}`
        : 'writeState was not granted.',
    );

    // ONLY SERVICES THIS WIDGET DECLARED ARE GRADED HERE, and the distinction cost a false
    // failure against a correct host. `announce` is deliberately undeclared so that
    // CHANNEL-010 and CHANNEL-011 have a refusal to observe — and a conformant host binds an
    // undeclared name to a THROWER, which is exactly what CHANNEL-010 requires of it.
    // Counting that throw as a CHANNEL-017 violation reported a host as wrong for obeying
    // the requirement two lines above.
    const returns = [];
    for (const name of ['recordEvent', 'announce']) {
      if (!declared.includes(name)) continue;
      const outcome = await callService(grant, name, name === 'announce' ? 'probe' : { verb: 'probe' });
      if (outcome.called) returns.push({ name, outcome });
    }
    observe(
      'CHANNEL-017',
      returns.length === 0
        ? null
        : returns.every(({ outcome }) => outcome.threw === null && outcome.value === undefined),
      returns.length === 0
        ? 'Neither recordEvent nor announce was both declared and granted.'
        : returns
            .map(({ name, outcome }) => `${name} -> ${outcome.threw ?? JSON.stringify(outcome.value)}`)
            .join(', '),
    );
  }

  /**
   * Find where the host's budget bites, in BOTH characters and encoded bytes.
   *
   * The discriminator for STATE-008 against STATE-009 is a pair of sweeps over payloads with
   * the same character counts and different byte counts. A host measuring characters refuses
   * both at the same CHARACTER count; a host measuring bytes refuses them at the same BYTE
   * count. Neither is observable from one write, which is why this sweeps.
   */
  async probeStateBudget(grant) {
    // EVERY RUNG REPORTS THE SERIALISED SIZE THE HOST ACTUALLY RECEIVED, and both the last
    // accepted rung and the first refused one. The pair is what lets the assertion bound the
    // host's budget from below and above under each hypothesis instead of comparing ratios —
    // see `state.js`. A ratio comparison ties on a doubling ladder against a three-byte
    // encoding, and the tie resolved to the wrong answer against a correct host.
    const sweep = async (bytesPerChar) => {
      let lastAccepted = null;
      for (const characters of LADDER) {
        const payload = { blob: payloadOf(characters, bytesPerChar) };
        const bytes = sizeOf(payload);
        let answer;
        try {
          answer = await grant.writeState(this.#scope, payload);
        } catch (error) {
          answer = { ok: false, code: 'threw', threw: String((error && error.message) || error) };
        }
        if (answer && answer.ok === false) {
          return {
            refusedAtCharacters: characters,
            refusedAtBytes: bytes,
            code: answer.code ?? null,
            lastAccepted,
          };
        }
        lastAccepted = { characters, bytes };
      }
      return { refusedAtCharacters: null, refusedAtBytes: null, code: null, lastAccepted };
    };

    const ascii = await sweep(1);
    const wide = await sweep(3);
    observe(
      'STATE-BUDGET-SWEEP',
      null,
      JSON.stringify({ ascii, wide, ceilingCharacters: LADDER[LADDER.length - 1] }),
    );

    // EXACTLY 4096 SERIALISED BYTES, which is the floor STATE-010 names. Offering a blob of
    // 4096 characters offers 4107 bytes and asks the host for more than the requirement does.
    //
    // A MEASUREMENT, NOT A VERDICT, AND THE CHANGE IS THE POINT. This call used to publish
    // `observe('STATE-010', <boolean>, …)`, and the tier mapped that boolean straight onto an
    // outcome. That put the grading rule inside the instrument — against this file's own
    // header, which says every verdict is computed in Node — and the rule it encoded was one
    // the specification does not state: it read a refusal at the floor as a violation. Under
    // STATE-010 the 4096 bytes are a WHOLE-ATTEMPT record, the host's own framing included,
    // so a conformant host on a 4096-byte store must refuse a 4096-byte payload. The probe
    // was failing correct hosts for being correct, and no assertion could be read to find out
    // why, because the reasoning was here rather than there.
    //
    // The offer itself is unchanged and still exactly right: 4096 serialised bytes is what
    // the requirement names. Only the reading of the answer has moved to `state.js`.
    const floorPayload = payloadOfBytes(4096, 1);
    const at4096 = await callService(grant, 'writeState', this.#scope, floorPayload);
    observe(
      'STATE-FLOOR-OFFER',
      null,
      JSON.stringify({
        offeredBytes: sizeOf(floorPayload),
        called: at4096.called,
        accepted: at4096.called ? at4096.threw === null && at4096.value?.ok !== false : null,
        code: at4096.called && at4096.value?.ok === false ? (at4096.value.code ?? null) : null,
        threw: at4096.threw,
      }),
    );

    const abovePayload = payloadOfBytes(8192, 1);
    const above = await callService(grant, 'writeState', this.#scope, abovePayload);
    observe(
      'STATE-011',
      above.called ? above.value?.ok !== false || above.value.code === 'budget' : null,
      above.called
        ? `A write of ${sizeOf(abovePayload)} serialised bytes answered ` +
          `${above.threw ?? JSON.stringify(above.value)}.`
        : 'writeState was not granted.',
    );

    // A known-good value goes in FIRST, so that "what the store holds after a refused write"
    // has something to be compared against. Without it, an empty store after a refusal is
    // indistinguishable from a store that was never written to.
    const anchor = payloadOf(256, 1);
    await callService(grant, 'writeState', this.#scope, { blob: anchor });

    const oversize = payloadOf(1_048_576, 1);
    const attempt = await callService(grant, 'writeState', this.#scope, { blob: oversize });
    const refused = attempt.threw === null ? attempt.value : { threw: attempt.threw };

    const readBack = (await callService(grant, 'readState', this.#scope)).value;
    const stored = readBack?.value?.blob;
    const heldFull = stored === oversize;
    const heldAnchor = stored === anchor;
    const heldPartial = typeof stored === 'string' && !heldFull && !heldAnchor;

    observe(
      'STATE-014',
      heldFull ? null : refused?.ok === false,
      heldFull
        ? 'The host committed the large payload in full, so no failure arose to report.'
        : `The write was not committed in full and the host answered ${JSON.stringify(refused)}.`,
    );
    observe(
      'STATE-015',
      heldFull ? true : refused?.ok !== true,
      `The host answered ${JSON.stringify(refused)} and the store holds ` +
        `${stored === undefined ? 'nothing' : `${stored.length} characters`} ` +
        `(the payload was ${oversize.length}).`,
    );
    observe(
      'STATE-016',
      !(heldPartial && oversize.startsWith(stored)),
      heldPartial && oversize.startsWith(stored)
        ? `The store holds a ${stored.length}-character PREFIX of the ${oversize.length}-character payload.`
        : `The store holds ${stored === undefined ? 'nothing' : `${stored.length} characters`}; no truncation seen.`,
    );
    observe(
      'STATE-017',
      !heldPartial,
      heldPartial
        ? `After the refused write the store holds ${stored.length} characters — neither the ` +
          `prior value (${anchor.length}) nor the attempted one (${oversize.length}).`
        : `After the refused write the store still holds ` +
          `${heldAnchor ? 'the prior value' : stored === undefined ? 'nothing' : 'the full payload'}.`,
    );
  }

  /** ENVELOPE-011/-012: state is keyed by (contentInstanceId, widgetId), never widgetId alone. */
  async probeStateKeying(grant) {
    // THE READ COMES FIRST, AND THE ORDER IS THE WHOLE MEASUREMENT.
    //
    // A host keying by the widget identifier alone hands this instance whatever the OTHER
    // instance stored. Writing first would overwrite that evidence with our own value and
    // read it straight back, which is exactly what a correct host also does -- so the two
    // become indistinguishable. Reading before writing is what separates them.
    const priorRead = (await callService(grant, 'readState', this.#scope)).value;
    const written = { marker: record.case };
    await callService(grant, 'writeState', this.#scope, written);
    const readBack = (await callService(grant, 'readState', this.#scope)).value;
    observe(
      'ENVELOPE-KEYING-READBACK',
      null,
      JSON.stringify({
        written,
        priorRead: priorRead?.value ?? null,
        readBack: readBack?.value ?? null,
      }),
    );
  }
}

// NOTHING IS REGISTERED HERE. MODULE-010 puts `customElements.define` on the HOST, and a
// module that registered itself would make two pinned versions of it impossible to load on
// one page — which is the property the whole module topology exists to keep.
