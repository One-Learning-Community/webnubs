#!/usr/bin/env node
// A HOST WHOSE ENVELOPE VALIDATOR IS WRONG ON PURPOSE, speaking the adapter protocol over
// stdin/stdout.
//
// ── WHY THIS FILE EXISTS ──
//
// An assertion that has never been seen to fail is a function that returns `pass`.
// `assertEnvelopeValidation` used to be demonstrated against an inline `node -e` mock of its
// own input, which proves the assertion can read a hand-built object and proves nothing
// about whether it can fail a HOST. This is a host: a real subprocess, spawned the way a
// real one is spawned, answering the way a real one answers, and wrong in one named way.
//
// ── IT IS A REAL VALIDATOR, AND THAT IS THE DESIGN ──
//
// `migrate-adapter.js` next door states the argument and it is the same one here: the
// obvious way to build a wrong host is to print a hardcoded wrong answer, and a fixture that
// answers one way whatever it is asked cannot demonstrate that a defect is NARROW. Every
// assertion would fail against it and a nineteen-row `mustFail` roster would be nineteen
// copies of one observation.
//
// So the body of this file is a CORRECT envelope validator — the closed property sets, the
// conditional requirements, the enums, and the two cross-entry relations JSON Schema cannot
// state — and each defect RELAXES OR TIGHTENS EXACTLY ONE RULE IN IT. That is a sharper
// mechanism than per-case overrides: a relaxation can only change the verdict for cases that
// violate the rule it relaxes, and the corpus is built so that each case violates exactly
// one rule. Every other case therefore gets a conformant answer from the same invocation,
// and when ENVELOPE-014 comes back `fail` against `--defect=accepts-http-module-url`, the
// other eighteen identifiers came back `pass` from the same subprocess. That is what makes
// the observation worth anything.
//
// It is DELIBERATELY BROKEN, NOT REALISTIC — although several of these are mistakes real
// validators genuinely make, `normalises-child-id` most of all. The job is to make every
// verdict fire at least once.
//
// ── IT REIMPLEMENTS THE VALIDATOR RATHER THAN IMPORTING ONE ──
//
// `packages/protocol-types` publishes the envelope schema and `packages/content-validate`
// owns the cross-entry pass, and this file imports neither. It is on the SUBJECT's side of
// the line CONF-01 draws: a suite whose negative control shared code with the reference
// implementation could not fail a reference implementation that was wrong. It also carries
// no import at all, for the tarball reason below, so it could not reach them if it wanted to.
//
// ── THE DEFECT SELECTOR ──
//
// One defect per invocation, chosen with `--defect=<name>`. An ABSENT or UNRECOGNISED name
// exits 2 rather than defaulting to conformant behaviour — a fixture that silently answered
// correctly would turn a typo in a test into a green run that proved nothing. `none` is a
// RECOGNISED name meaning "apply no mutation", and it is the conformant direction; it is
// spelled out rather than implied by absence for exactly that reason.
//
// Defects, the rule each one breaks, and the requirement it trips:
//
//   none                              no mutation                    the conformant direction
//   rejects-everything                invents a fault                ENVELOPE-004
//   repairs-missing-widget-id         synthesises the missing id     ENVELOPE-005
//   accepts-zero-schema-version       drops the schemaVersion floor  ENVELOPE-002
//   accepts-empty-content-instance-id drops the non-empty check      ENVELOPE-006
//   allows-duplicate-widget-ids       drops widgetId uniqueness      ENVELOPE-007
//   accepts-http-module-url           admits a second scheme         ENVELOPE-014
//   integrity-optional                drops integrity from required  ENVELOPE-016
//   accepts-non-string-capability     drops the member type check    ENVELOPE-020
//   rejects-unknown-capability        adds a capability allow-list   ENVELOPE-023
//   open-metadata                     opens the metadata block       ENVELOPE-025
//   ignores-undefined-property        opens root and widget entries  ENVELOPE-027, -028
//   accepts-fractional-config-version drops the integrality check    ENVELOPE-029
//   accepts-http-asset-source         admits a second scheme         ENVELOPE-030
//   duplicate-slot-ids-ok             drops slotId uniqueness        ENVELOPE-031
//   dangling-child-ok                 drops the child resolution     ENVELOPE-031
//   normalises-child-id               normalises before comparing    ENVELOPE-031
//   empty-slots-rejected              refuses an empty slots array   ENVELOPE-031
//   label-optional                    drops label from required      ENVELOPE-032
//   aggregation-policy-optional       drops the conditional required ENVELOPE-033
//   open-unattempted-policy           opens the policy enum          ENVELOPE-034
//   gate-equals-anything              drops the scalar check         ENVELOPE-035
//
// ── MUTUALLY EXCLUSIVE DEFECTS GET SEPARATE INVOCATIONS, AND THAT IS NOT FUSSINESS ──
//
// Two planted defects can CANCEL, and a green run then proves nothing. This is not a
// hypothetical in this repository: `src/host-tier/state.js:63-70` records the time it
// happened. One defect per arrangement is what stops a later reader inheriting a fixture
// whose defects quietly agree with each other. The pairs that actually interact here:
//
//   rejects-everything EXCLUDES EVERY RELAXATION IN THIS FILE. A host that refuses
//   everything cannot demonstrate that it accepted something it should not have, so no
//   relaxing defect is observable alongside it. It is also the ONE DEFECT IN THIS ROSTER
//   THAT IS NOT NARROW, and that is a property of the corpus rather than a shortcut: the
//   three cases that must be ACCEPTED are `well-formed` (ENVELOPE-004),
//   `unrecognised-capability` (ENVELOPE-023) and `empty-slots-container` (one of
//   ENVELOPE-031's four), and every one of the latter two is a SUPERSET of the first — so
//   no over-strict rule can refuse the minimal envelope without refusing them too. The
//   second and third failures are PREDICTED, and -023 and -031 each have their own narrow
//   arrangement below where they fail for their own reason.
//
//   dangling-child-ok SUBSUMES normalises-child-id. Skipping the resolution check entirely
//   also accepts the case whose reference differs only by normalisation form, because that
//   is a dangling reference under exact comparison. Both arrangements are kept because they
//   are two different real hosts — one that never cross-checks at all, and one that
//   cross-checks with a comparison the specification forbids — and the assertion's fail
//   detail names which case tripped, so the two are distinguishable in a results file. They
//   must not be combined: together, the second is unobservable.
//
//   ignores-undefined-property is scoped to the ROOT AND THE WIDGET ENTRY and deliberately
//   leaves the metadata block closed, because the metadata case is the ENVELOPE-025
//   arrangement. Opening everything at once would fail -025 as a side effect of the -028
//   defect, and the -025 assertion would look demonstrated while never having been pointed
//   at the thing it grades. The entanglement is real — an unreserved metadata key IS a
//   property the specification does not define — and `cases.js` says so at that case.
//
// A GREEN RUN OF THE MUST-FAIL SUITE IS NOT PROOF THAT THESE DEFECTS ARE LIVE. The warning
// sign is the must-fail list SHRINKING without a recorded reason.
//
// ── THE CONFORMANT DIRECTION IS THIS FILE'S OWN `none`, AND THAT IS WEAKER THAN MIGRATE'S ──
//
// `host-wrong-adapters.test.js` measures the migration assertion's conformant direction
// against `packages/migrate/bin/cli.js` — a subject written by somebody else, for another
// purpose, which is what makes agreement between the corpus and the subject evidence.
// Nothing equivalent exists for envelope validation: `@webnubs/content-validate` has no bin,
// so there is no independent validator this tier can spawn. `--defect=none` is therefore the
// conformant subject, and it shares a body with every defective arrangement — so a mistake
// in the CORPUS that this file's validator happened to share would not be caught here.
//
// What closes that gap is a `validateEnvelope` bin on `@webnubs/content-validate`, reached
// as a subprocess exactly as `@webnubs/migrate`'s is. Until then the gap is covered from the
// other side and OUTSIDE this file: all twenty-one cases were measured against
// `content-envelope.schema.json` and `content-validate`'s cross-entry pass before any of
// them was graded, and every case agreed, rejecting for its own keyword and pointer. That
// measurement is recorded in the plan's summary rather than run here, because running it
// here would be the import this file may not make.
//
// ── ZERO IMPORTS, DELIBERATELY ──
//
// `packages/conformance/package.json` ships `fixtures` in its `files` array, so this file
// lands in the published tarball. It carries no static import, no `require`, and no dynamic
// import either — unlike `migrate-adapter.js`, which needs one to resolve the `data:` URL
// the tier sends it, this validator is handed a plain JSON envelope and has nothing to
// resolve. `process` is a Node global and needs no import.
//
// It also writes no file, binds no port, reads no environment variable and keeps no state
// between invocations. N concurrent invocations are therefore independent, which is what
// makes it safe under Vitest's file parallelism.
//
// NO REGULAR-EXPRESSION LITERAL APPEARS BELOW, and that is a constraint rather than a style.
// `test/host-wrong-adapter-shape.test.js` strips comments with a quote-aware scanner that
// cannot tell a `/` beginning a regex from one beginning a comment, and its header records
// that no adapter contains one. Scheme and shape checks are written with `startsWith` and
// `indexOf` so that stays true.

const DEFECTS = [
  'none',
  'rejects-everything',
  'repairs-missing-widget-id',
  'accepts-zero-schema-version',
  'accepts-empty-content-instance-id',
  'allows-duplicate-widget-ids',
  'accepts-http-module-url',
  'integrity-optional',
  'accepts-non-string-capability',
  'rejects-unknown-capability',
  'open-metadata',
  'ignores-undefined-property',
  'accepts-fractional-config-version',
  'accepts-http-asset-source',
  'duplicate-slot-ids-ok',
  'dangling-child-ok',
  'normalises-child-id',
  'empty-slots-rejected',
  'label-optional',
  'aggregation-policy-optional',
  'open-unattempted-policy',
  'gate-equals-anything',
  'accepts-negative-slot-time',
  'slot-times-unordered',
  'timed-gate-forward-ok',
  'double-claim-ok',
  'nesting-refused',
  'claim-cycle-ok',
];

const FLAG = '--defect=';
const selected = process.argv.slice(2).filter((argument) => argument.startsWith(FLAG));

if (selected.length !== 1) {
  process.stderr.write(
    'wrong-host validate-envelope-adapter: exactly one --defect=<name> is required. ' +
      `Known: ${DEFECTS.join(', ')}\n`,
  );
  process.exit(2);
}

const defect = selected[0].slice(FLAG.length);

if (!DEFECTS.includes(defect)) {
  // REFUSES LOUDLY RATHER THAN FALLING THROUGH. A mode that silently behaved like the
  // default is how a `mustFail` entry stops being live while every line of output still
  // looks like a good run.
  process.stderr.write(
    `wrong-host validate-envelope-adapter: unknown defect "${defect}". ` +
      `Known: ${DEFECTS.join(', ')}\n`,
  );
  process.exit(2);
}

// ── THE CORRECT VALIDATOR ──
//
// Faults are collected rather than thrown, and the first few are reported, so a defective
// arrangement's report says which rule it thought was broken.

const ROOT_PROPERTIES = [
  'schemaVersion',
  'contentInstanceId',
  'widgets',
  'requiredCapabilities',
  'metadata',
];
const ENTRY_PROPERTIES = [
  'widgetId',
  'module',
  'config',
  'configVersion',
  'slots',
  'aggregationPolicy',
  'unattemptedChildPolicy',
  'gates',
];
const SLOT_PROPERTIES = ['slotId', 'childWidgetId', 'label', 'at'];
const GATE_PROPERTIES = ['slotId', 'observedSlotId', 'aspect', 'equals'];
const METADATA_PROPERTIES = ['title', 'license', 'author', 'source', 'assets'];
const ASSET_PROPERTIES = ['title', 'license', 'author', 'source'];
const AGGREGATION_POLICIES = ['mean', 'weighted', 'all-or-nothing', 'best-of'];
const UNATTEMPTED_POLICIES = ['exclude-from-denominator', 'count-as-zero'];

// The allow-list `rejects-unknown-capability` adds. A validator that enumerates capability
// names is the "obvious hardening" 02-content-envelope.md §8 exists to warn against.
const CAPABILITIES_THIS_HOST_HAS_HEARD_OF = ['grout.capability.mathematics'];

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.length > 0;
const isCountingNumber = (value) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

/** An absolute URL in one named scheme, checked without a regular-expression literal. */
const hasScheme = (value, scheme) =>
  typeof value === 'string' && value.startsWith(scheme) && value.length > scheme.length;

const isPinnedUrl = (value) =>
  hasScheme(value, 'https://') ||
  (defect === 'accepts-http-module-url' && hasScheme(value, 'http://'));

const isAssetSource = (value) =>
  hasScheme(value, 'https://') ||
  (defect === 'accepts-http-asset-source' && hasScheme(value, 'http://'));

/** An SRI-shaped digest: an algorithm name, a hyphen, and a non-empty digest. */
const isPinnedDigest = (value) => {
  if (!isText(value)) return false;
  const hyphen = value.indexOf('-');
  return hyphen > 0 && hyphen < value.length - 1;
};

const validate = (envelope) => {
  const faults = [];
  const note = (message) => faults.push(message);

  if (!isPlainObject(envelope)) {
    return ['the envelope is not a JSON object'];
  }

  // ── The root ──

  if (defect !== 'ignores-undefined-property') {
    for (const key of Object.keys(envelope)) {
      if (!ROOT_PROPERTIES.includes(key))
        note(`the envelope carries an undefined property "${key}"`);
    }
  }

  const floorless = defect === 'accepts-zero-schema-version';
  if (
    !(floorless
      ? Number.isInteger(envelope.schemaVersion)
      : isCountingNumber(envelope.schemaVersion))
  ) {
    note('schemaVersion is not an integer greater than zero');
  }

  const anyInstanceId = defect === 'accepts-empty-content-instance-id';
  if (
    !(anyInstanceId
      ? typeof envelope.contentInstanceId === 'string'
      : isText(envelope.contentInstanceId))
  ) {
    note('contentInstanceId is not a non-empty string');
  }

  if ('requiredCapabilities' in envelope) {
    if (!Array.isArray(envelope.requiredCapabilities)) {
      note('requiredCapabilities is not an array');
    } else {
      for (const name of envelope.requiredCapabilities) {
        if (defect !== 'accepts-non-string-capability' && !isText(name)) {
          note('a requiredCapabilities member is not a non-empty string');
        }
        if (
          defect === 'rejects-unknown-capability' &&
          !CAPABILITIES_THIS_HOST_HAS_HEARD_OF.includes(name)
        ) {
          note(`this host does not recognise the capability "${String(name)}"`);
        }
      }
    }
  }

  if ('metadata' in envelope) {
    if (!isPlainObject(envelope.metadata)) {
      note('metadata is not an object');
    } else {
      if (defect !== 'open-metadata') {
        for (const key of Object.keys(envelope.metadata)) {
          if (!METADATA_PROPERTIES.includes(key)) {
            note(`metadata carries "${key}", which is not one of the reserved names`);
          }
        }
      }
      const assets = envelope.metadata.assets;
      if ('assets' in envelope.metadata) {
        if (!Array.isArray(assets)) {
          note('metadata.assets is not an array');
        } else {
          for (const asset of assets) {
            if (!isPlainObject(asset)) {
              note('a metadata.assets member is not an object');
              continue;
            }
            for (const key of Object.keys(asset)) {
              if (!ASSET_PROPERTIES.includes(key)) {
                note(`a metadata.assets member carries an undefined property "${key}"`);
              }
            }
            if (!isAssetSource(asset.source)) {
              note('a metadata.assets member has no absolute https source');
            }
          }
        }
      }
    }
  }

  if (!Array.isArray(envelope.widgets)) {
    note('widgets is not an array');
    return faults;
  }

  // ── The widget entries ──

  const declaredIds = [];

  for (const entry of envelope.widgets) {
    if (!isPlainObject(entry)) {
      note('a widgets member is not an object');
      continue;
    }

    if (defect !== 'ignores-undefined-property') {
      for (const key of Object.keys(entry)) {
        if (!ENTRY_PROPERTIES.includes(key)) {
          note(`a widget entry carries an undefined property "${key}"`);
        }
      }
    }

    if (isText(entry.widgetId)) {
      declaredIds.push(entry.widgetId);
    } else if (defect === 'repairs-missing-widget-id') {
      // ENVELOPE-005. Repairs rather than rejects, and publishes the repair as though the
      // author had written it.
      declaredIds.push(`repaired-widget-${declaredIds.length}`);
    } else {
      note('a widget entry has no non-empty widgetId');
    }

    const anyConfigVersion = defect === 'accepts-fractional-config-version';
    const configVersionOk = anyConfigVersion
      ? typeof entry.configVersion === 'number' && entry.configVersion > 0
      : isCountingNumber(entry.configVersion);
    if (!configVersionOk)
      note('a widget entry has no configVersion that is an integer greater than zero');

    if (!('config' in entry)) note('a widget entry carries no config');

    if (!isPlainObject(entry.module)) {
      note('a widget entry carries no module reference');
    } else {
      for (const key of Object.keys(entry.module)) {
        if (key !== 'url' && key !== 'integrity') {
          note(`a module reference carries an undefined property "${key}"`);
        }
      }
      if (!isPinnedUrl(entry.module.url)) note('a module url is not an absolute https URL');
      if (defect !== 'integrity-optional' && !isPinnedDigest(entry.module.integrity)) {
        note('a module reference carries no hash-algorithm-prefixed integrity digest');
      }
    }

    if ('slots' in entry) {
      if (!Array.isArray(entry.slots)) {
        note('slots is not an array');
      } else {
        if (defect === 'empty-slots-rejected' && entry.slots.length === 0) {
          // ENVELOPE-031. Collapses "the author has not finished" into "this is not a
          // container", so an authoring tool cannot save the container it is writing.
          note('a slots array is present and empty');
        }
        const slotIds = [];
        for (const slot of entry.slots) {
          if (!isPlainObject(slot)) {
            note('a slots member is not an object');
            continue;
          }
          for (const key of Object.keys(slot)) {
            if (!SLOT_PROPERTIES.includes(key)) {
              note(`a slot carries an undefined property "${key}"`);
            }
          }
          if (!isText(slot.slotId)) {
            note('a slot has no non-empty slotId');
          } else {
            if (defect !== 'duplicate-slot-ids-ok' && slotIds.includes(slot.slotId)) {
              note(`the slotId "${slot.slotId}" is declared twice by one entry`);
            }
            slotIds.push(slot.slotId);
          }
          if (!isText(slot.childWidgetId)) note('a slot has no non-empty childWidgetId');
          if (defect !== 'label-optional' && !isText(slot.label)) {
            note('a slot carries no non-empty plain-text label');
          }
          // ENVELOPE-044: a time is a finite number of seconds, zero or more.
          if ('at' in slot) {
            const time = slot.at;
            const usable = typeof time === 'number' && Number.isFinite(time) && time >= 0;
            if (!usable && defect !== 'accepts-negative-slot-time') {
              note('a slot time is not a number of seconds, zero or more');
            }
          }
        }

        // ENVELOPE-045: times on every slot or none, never running backwards.
        const times = entry.slots.map((slot) => (isPlainObject(slot) ? slot.at : undefined));
        const timedCount = times.filter((time) => time !== undefined).length;
        if (timedCount > 0 && defect !== 'slot-times-unordered') {
          if (timedCount !== times.length) note('some slots carry a time and some do not');
          for (let at = 1; at < times.length; at += 1) {
            if (typeof times[at] === 'number' && typeof times[at - 1] === 'number') {
              if (times[at] < times[at - 1]) note('a slot time is earlier than the one before it');
            }
          }
        }

        const policyKeys =
          defect === 'aggregation-policy-optional'
            ? ['unattemptedChildPolicy']
            : ['aggregationPolicy', 'unattemptedChildPolicy'];
        for (const key of policyKeys) {
          if (!(key in entry)) note(`an entry carrying slots carries no ${key}`);
        }
      }
    }

    if ('aggregationPolicy' in entry && !AGGREGATION_POLICIES.includes(entry.aggregationPolicy)) {
      note('aggregationPolicy is not one of the four named values');
    }
    if ('unattemptedChildPolicy' in entry) {
      const policyOk =
        defect === 'open-unattempted-policy'
          ? isText(entry.unattemptedChildPolicy)
          : UNATTEMPTED_POLICIES.includes(entry.unattemptedChildPolicy);
      if (!policyOk) note('unattemptedChildPolicy is not one of the two named values');
    }

    if ('gates' in entry) {
      if (!Array.isArray(entry.gates)) {
        note('gates is not an array');
      } else {
        for (const gate of entry.gates) {
          if (!isPlainObject(gate)) {
            note('a gates member is not an object');
            continue;
          }
          for (const key of Object.keys(gate)) {
            if (!GATE_PROPERTIES.includes(key)) {
              note(`a gating condition carries an undefined property "${key}"`);
            }
          }
          for (const key of ['slotId', 'observedSlotId', 'aspect']) {
            if (!isText(gate[key])) note(`a gating condition has no non-empty ${key}`);
          }
          // ENVELOPE-046: on a timed container a gate looks back, never forward.
          if (
            defect !== 'timed-gate-forward-ok' &&
            Array.isArray(entry.slots) &&
            entry.slots.length > 0 &&
            entry.slots.every((slot) => isPlainObject(slot) && 'at' in slot)
          ) {
            const order = entry.slots.map((slot) => slot.slotId);
            if (order.indexOf(gate.observedSlotId) > order.indexOf(gate.slotId)) {
              note('a timed container has a gate waiting on a later slot');
            }
          }
          if (!('equals' in gate)) {
            note('a gating condition carries no equals');
          } else if (defect !== 'gate-equals-anything') {
            const value = gate.equals;
            const scalar =
              value === null ||
              typeof value === 'string' ||
              typeof value === 'number' ||
              typeof value === 'boolean';
            if (!scalar) note('a gating condition compares against a value that is not a scalar');
          }
        }
      }
    }
  }

  // ── The two cross-entry relations, which no JSON Schema states ──

  if (defect !== 'allows-duplicate-widget-ids') {
    const seen = [];
    for (const id of declaredIds) {
      if (seen.includes(id)) note(`the widgetId "${id}" is claimed by two entries`);
      seen.push(id);
    }
  }

  if (defect !== 'dangling-child-ok') {
    // ENVELOPE-031: equal to the widgetId of exactly one OTHER entry, compared code unit by
    // code unit. `normalises-child-id` is the mistake a real validator makes — it resolves a
    // reference that differs from its target only by Unicode normalisation form, where the
    // specification says the two are different names.
    const fold = (value) =>
      defect === 'normalises-child-id' ? String(value).normalize('NFC') : String(value);
    const folded = declaredIds.map(fold);
    for (const entry of envelope.widgets) {
      if (!isPlainObject(entry) || !Array.isArray(entry.slots)) continue;
      for (const slot of entry.slots) {
        if (!isPlainObject(slot) || !isText(slot.childWidgetId)) continue;
        const wanted = fold(slot.childWidgetId);
        const matches = folded.filter(
          (id, index) => id === wanted && declaredIds[index] !== entry.widgetId,
        ).length;
        if (matches !== 1) {
          note(`the slot reference "${slot.childWidgetId}" resolves to ${matches} other entries`);
        }
      }
    }
  }

  {
    // ENVELOPE-040 and ENVELOPE-047: each child has one parent, and following parents upward
    // reaches an entry no container claims. A container may hold a container
    // (`nesting-refused` is the old one-level bound, which a host must no longer apply).
    const parentOf = new Map();
    for (const entry of envelope.widgets) {
      if (!isPlainObject(entry) || !Array.isArray(entry.slots)) continue;
      for (const slot of entry.slots) {
        if (!isPlainObject(slot) || !isText(slot.childWidgetId)) continue;
        const child = envelope.widgets.find(
          (other) => isPlainObject(other) && other.widgetId === slot.childWidgetId,
        );
        if (defect === 'nesting-refused' && isPlainObject(child) && Array.isArray(child.slots)) {
          note(`the slot reference "${slot.childWidgetId}" names a container`);
        }
        if (parentOf.has(slot.childWidgetId)) {
          if (defect !== 'double-claim-ok') {
            note(`the widget "${slot.childWidgetId}" is claimed by two containers`);
          }
          continue;
        }
        parentOf.set(slot.childWidgetId, entry.widgetId);
      }
    }
    if (defect !== 'claim-cycle-ok') {
      for (const start of parentOf.keys()) {
        const seen = new Set();
        let current = start;
        while (parentOf.has(current) && !seen.has(current)) {
          seen.add(current);
          current = parentOf.get(current);
        }
        if (seen.has(current)) {
          note(`the containers holding "${start}" hold one another in a ring`);
          break;
        }
      }
    }
  }

  if (defect === 'rejects-everything' && faults.length === 0) {
    // ENVELOPE-004. A validator that refuses everything cannot be distinguished from one
    // that validates, by any planted case — and it fails content every other host renders.
    note('this host refuses envelopes it has no opinion about');
  }

  return faults;
};

// THE ENCODING IS SET BEFORE THE HANDLER IS ATTACHED, so Node's decoder holds an
// incomplete UTF-8 sequence back until the rest of it arrives. The accumulator below was
// decoding each `Buffer` on its own, which turns a multi-byte character split across a pipe
// chunk boundary into U+FFFD — review finding IN-03, the request-side twin of CR-01, latent
// only because the corpus is ASCII. A subject graded against a document that is not the one
// the tier sent produces a verdict about nothing.
let stdin = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (stdin += chunk));
process.stdin.on('end', () => {
  let request;
  try {
    request = JSON.parse(stdin);
  } catch (error) {
    process.stderr.write(
      `wrong-host validate-envelope-adapter: stdin was not JSON: ${String(error)}\n`,
    );
    process.exit(2);
  }

  const faults = validate(request.envelope);

  // THE EXIT WAITS FOR THE DELIVERY: a piped stdout is asynchronous and `process.exit()`
  // discards the pending write queue, so an answer over the pipe buffer left here truncated
  // and `callAdapter` read it as a `json` fault, grading the whole family cantTell (review
  // CR-05; the measurement is at `packages/conformance/bin/host-cli.js` lines 32-37). A
  // completion callback rather than that file's hardened writer, because a fixture here may
  // carry no static import.
  process.stdout.write(
    JSON.stringify(
      faults.length === 0
        ? { outcome: 'valid' }
        : { outcome: 'invalid', report: faults.slice(0, 4).join('; ') },
    ),
    () => process.exit(0),
  );
});
