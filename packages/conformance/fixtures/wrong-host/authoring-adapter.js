#!/usr/bin/env node
// A HOST WHOSE AUTHORING PATH IS WRONG ON PURPOSE, speaking the adapter protocol over
// stdin/stdout, answering all three asks.
//
// ── WHY THIS FILE EXISTS ──
//
// An assertion that has never been seen to fail is a function that returns `pass`. This is
// the subject that makes `assertAuthoringPath`'s twelve verdicts observations rather than
// intentions: a real subprocess, spawned the way a real host's adapter is spawned, answering
// the way a real one answers, and wrong in one named way per invocation.
//
// ── IT IS A REAL AUTHORING PATH, AND THAT IS THE DESIGN ──
//
// `migrate-adapter.js` and `validate-envelope-adapter.js` next door both state the argument
// and it is the same one here. The obvious way to build a wrong host is to print a hardcoded
// wrong answer, and a fixture that answers one way whatever it is asked cannot demonstrate
// that a defect is NARROW — every assertion would fail against it and a twelve-row `mustFail`
// roster would be twelve copies of one observation.
//
// So the body below is a CORRECT authoring path: it reads the declared revision off the
// widget entry and the target off the form schema, resolves the records modules the request
// names, walks the chain in ascending order through the window between the two, derives the
// needs-attention set from the post-migration config and the target schema, opens content
// whether or not that set is empty, and refuses to publish while it is not. Each defect
// RELAXES OR TIGHTENS EXACTLY ONE RULE IN IT. Every other case therefore gets a conformant
// answer from the same invocation, and when MIGRATE-043 comes back `fail` against
// `--defect=top-level-only`, eleven other identifiers came back `pass` from the same
// subprocess. That is what makes the observation worth anything.
//
// It is DELIBERATELY BROKEN, NOT REALISTIC — although several of these are mistakes real
// products genuinely make, `gates-opening` and `falsy-absence` most of all. The job is to
// make every verdict fire at least once.
//
// ── IT REIMPLEMENTS THE PATH RATHER THAN IMPORTING ONE ──
//
// The derivation lives in `packages/studio-editor` and the runner in `packages/migrate`, and
// this file imports neither. It is on the SUBJECT's side of the line CONF-01 draws: a suite
// whose negative control shared code with the reference implementation could not fail a
// reference implementation that was wrong. It carries no static import at all, for the
// tarball reason below, so it could not reach them if it wanted to.
//
// ── THE DEFECT SELECTOR ──
//
// One defect per invocation, chosen with `--defect=<name>`. An ABSENT or UNRECOGNISED name
// exits 2 rather than defaulting to conformant behaviour — a fixture that silently answered
// correctly would turn a typo in a test into a green run that proved nothing. `none` is a
// RECOGNISED name meaning "apply no mutation", and it is spelled out rather than implied by
// absence for exactly that reason.
//
// Defects, the rule each one breaks, and the requirement it trips:
//
// EVERY ROW BELOW IS MEASURED, NOT PREDICTED. The right-hand column is what the assertion
// actually returned for that arrangement, read off a real run before this table was written.
// Four arrangements trip more than one identifier; each extra is named here rather than
// discovered by a later reader, and every one of those identifiers ALSO has its own narrow
// arrangement further down where it fails for its own reason.
//
//   none                      no mutation                          the conformant direction
//   declared-from-the-schema  takes the declared revision from      MIGRATE-013
//                             the schema instead of the entry         + -033, -045, -046
//   target-from-the-entry     takes the target from the entry       MIGRATE-014
//                             instead of the schema                   + -033, -045, -046
//   stringifies-revisions     resolves both correctly, reports      MIGRATE-013, -014
//                             them as strings
//   opens-without-migrating   computes the chain for the notice     MIGRATE-033 + -045
//                             and returns the STORED config
//   reads-the-declaration     takes the set from a declaration      MIGRATE-038, -039
//                             carried in the content
//   stale-subject             derives from the entry's stored       MIGRATE-038
//                             config, not the one it was handed
//   ignores-the-default       drops the has-no-default condition    MIGRATE-040
//   reports-optional-fields   drops the is-required condition       MIGRATE-040
//   falsy-absence             tests the VALUE instead of the key    MIGRATE-041, -042 + -043
//   inherited-key-presence    tests `key in config`, so the         MIGRATE-041
//                             prototype chain answers for a field
//   top-level-only            does not descend into groups or       MIGRATE-043
//                             into repeatable-group items
//   publishes-anyway          drops the publish gate                MIGRATE-044
//                                                                     + FORM-055
//   publishes-invalid-settings gates only on holes, not on whether   FORM-055
//                             the settings satisfy the schema
//   refuses-clean-publish     refuses a publish with no holes       MIGRATE-044
//   partial-write-on-refusal  refuses AND returns an envelope       MIGRATE-044
//   gates-opening             refuses to open while a field         MIGRATE-045
//                             needs attention
//   opens-reporting-no-holes  opens, reports an empty set           MIGRATE-045
//   silent-chain              migrates and reports no steps         MIGRATE-046
//   drops-lossy               reports the steps without `lossy`     MIGRATE-046
//
// ── MUTUALLY EXCLUSIVE DEFECTS GET SEPARATE INVOCATIONS, AND THAT IS NOT FUSSINESS ──
//
// Two planted defects can CANCEL, and a green run then proves nothing. This is not a
// hypothetical in this repository: `src/host-tier/state.js:63-70` records the time it
// happened — two lenient arrangements agreed with each other and the tier ended up failing a
// CONFORMANT host for obeying a requirement, with every line of output looking healthy. One
// defect per arrangement is what stops a later reader inheriting that. The pairs that
// actually interact here, and why each would be unobservable combined:
//
//   gates-opening EXCLUDES opens-reporting-no-holes. A host that REFUSES to open content
//   with a hole in it never reaches the point of reporting a set on the open path, so the
//   second defect has nothing to act on. They are also two different real hosts — one that
//   built a trap and one that opened the door and forgot to say what was wrong — and the
//   assertion's detail distinguishes them, so both are kept and neither is combined.
//
//   publishes-anyway EXCLUDES refuses-clean-publish AND partial-write-on-refusal. A host
//   that never refuses cannot demonstrate refusing badly. Both of the others are about the
//   SHAPE of a refusal, and there is no refusal to shape.
//
//   refuses-clean-publish EXCLUDES partial-write-on-refusal only in the direction that
//   matters: combined, every publish refuses and returns an envelope, and the verdict could
//   not say which of the two broke it. Separate, the fail detail names either "answered
//   published where refused was owed" or "refused and STILL RETURNED AN ENVELOPE".
//
//   reads-the-declaration EXCLUDES stale-subject. The declaration decides the answer before
//   any config is consulted, so a host doing both consults neither config and the second
//   defect is invisible. This pair is the reason the corpus's `derived-not-declared` case
//   has a stored config that DIFFERS from the edited one: without that asymmetry the two
//   defects would have produced the same answer and MIGRATE-038 could never have been
//   separated from MIGRATE-039.
//
//   declared-from-the-schema EXCLUDES target-from-the-entry. Applied together the two
//   endpoints collapse onto the same number from both directions, the window selects
//   nothing, and each defect looks exactly like the other's effect. stringifies-revisions
//   excludes both for a different reason: a revision that is both wrong and stringified
//   fails MIGRATE-013 twice over, and the case that exists to prove the comparison is
//   uncoerced would be proving something else.
//
//   silent-chain EXCLUDES drops-lossy. No reported steps means no `lossy` flag to drop, so
//   combined, the second is unobservable — the same subsumption `dangling-child-ok` has over
//   `normalises-child-id` in the validator fixture next door.
//
// ── THE FOUR ARRANGEMENTS THAT ARE NOT NARROW, AND WHY EACH IS A FACT ABOUT THE CORPUS ──
//
//   falsy-absence trips MIGRATE-041, -042 AND -043. The rule it relaxes is the absence test
//   itself, and two cases deliberately carry falsy values — `absence-by-key` at the top
//   level and `group-item` inside a repeatable item — so the relaxation changes the answer
//   for both, and the second of those is the case -043 is graded on. -041 has its own narrow
//   arrangement in inherited-key-presence and -043 has one in top-level-only.
//
//   declared-from-the-schema and target-from-the-entry each trip THREE more: -033, -045 and
//   -046. One structural reason covers all six. Collapsing the two endpoints onto one number
//   empties the window, so NOTHING MIGRATES on any open case — the config comes back
//   unmigrated (-033), the needs-attention set derived from that unmigrated config names
//   fields the migrated one would not (-045), and there are no applied steps left to report
//   (-046). This is not a defect that could have been made narrower; a wrong endpoint is a
//   wrong chain. All three have their own narrow arrangements below.
//
//   opens-without-migrating trips -033 and -045, for the near half of the same reason: the
//   unmigrated config of the case with a hole in it is missing the field the chain RENAMES
//   as well as the one it adds, so the set that comes back names two holes where one was
//   owed. -045 has two narrow arrangements of its own.
//
// A GREEN RUN OF THE MUST-FAIL SUITE IS NOT PROOF THAT THESE DEFECTS ARE LIVE. The warning
// sign is the must-fail list SHRINKING without a recorded reason.
//
// ── THE CONFORMANT DIRECTION IS AN INDEPENDENT SUBJECT, AND THAT IS STRONGER THAN LAST TIME ──
//
// `host-wrong-adapters.test.js` measures this family's conformant direction against
// `apps/studio-harness/bin/cli.js` — a harness written for another purpose, by another plan,
// against the real derivation and the real runner. Agreement between the corpus and that
// subject is therefore evidence, in a way `--defect=none` on this file could never be: this
// file shares a body with every defective arrangement, so a mistake in the CORPUS that this
// file's path happened to share would not be caught by it.
//
// That is the gap the envelope family recorded and could not close, because
// `@webnubs/content-validate` has no bin to spawn. This family has one, so the gap is closed
// here rather than named. `--defect=none` is kept anyway, as the narrowness control: it is
// how a reader checks that a defect changed exactly one answer.
//
// ── ZERO STATIC IMPORTS, DELIBERATELY ──
//
// `packages/conformance/package.json` ships `fixtures` in its `files` array, so this file
// lands in the published tarball. It carries no static import and no `require`. It DOES
// carry one dynamic `import()`, whose argument is an expression and never a literal: the
// corpus sends records modules as `data` URLs because a migration record holds a function
// and a function does not survive `JSON.stringify`, and resolving the URL the tier SENT is
// part of the behaviour being graded. `migrate-adapter.js` relies on the same mechanism and
// `test/host-wrong-adapter-shape.test.js` forbids the literal form specifically.
//
// It writes no file, binds no port, reads no environment variable and keeps no state between
// invocations. N concurrent invocations are therefore independent, which is what makes it
// safe under Vitest's file parallelism.
//
// NO REGULAR-EXPRESSION LITERAL APPEARS BELOW, and that is a constraint rather than a style.
// `test/host-wrong-adapter-shape.test.js` strips comments with a quote-aware scanner that
// cannot tell a slash beginning a regex from one beginning a comment, and its header records
// that no adapter contains one. Splitting and prefix tests are written with plain string
// methods so that stays true.

// `process` IS A NODE GLOBAL AND IS USED AS ONE HERE RATHER THAN IMPORTED, because importing
// `node:process` would be a static import and this file may not carry one. `eslint.config.js`
// declares the Node globals for `fixtures/wrong-host/*-adapter.js` in its
// `webnubs/wrong-host-adapter-subjects` block, which is what makes that legal for every
// adapter here rather than for the ones that remembered a directive.

const DEFECTS = [
  'none',
  'declared-from-the-schema',
  'target-from-the-entry',
  'stringifies-revisions',
  'opens-without-migrating',
  'reads-the-declaration',
  'stale-subject',
  'ignores-the-default',
  'reports-optional-fields',
  'falsy-absence',
  'inherited-key-presence',
  'top-level-only',
  'publishes-anyway',
  'refuses-clean-publish',
  'partial-write-on-refusal',
  'publishes-invalid-settings',
  'gates-opening',
  'opens-reporting-no-holes',
  'silent-chain',
  'drops-lossy',
];

const FLAG = '--defect=';
const selected = process.argv.slice(2).filter((argument) => argument.startsWith(FLAG));

if (selected.length !== 1) {
  process.stderr.write(
    'wrong-host authoring-adapter: exactly one --defect=<name> is required. ' +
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
    `wrong-host authoring-adapter: unknown defect "${defect}". Known: ${DEFECTS.join(', ')}\n`,
  );
  process.exit(2);
}

// ── THE CORRECT AUTHORING PATH ──

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Read an own DATA property. Not `source[key]`, and the difference is a whole requirement.
 *
 * `key` arrives inside widget-supplied JSON, so `source[key]` answers `function toString`,
 * `Object` and the root prototype for three perfectly ordinary field names. Going through
 * the descriptor asks the only question a walk has — did this document say anything under
 * this name — and asks it without running the document's code.
 */
const readOwn = (source, key) => {
  if (!isPlainObject(source) && !Array.isArray(source)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor === undefined || !('value' in descriptor)) return undefined;
  return descriptor.value;
};

const hasOwnData = (source, key) => {
  if (!isPlainObject(source) && !Array.isArray(source)) return false;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  return descriptor !== undefined && 'value' in descriptor;
};

/** A JSON Pointer segment, escaped. MIGRATE-043's items need the index form too. */
const joinPointer = (prefix, segment) =>
  `${prefix}/${String(segment).split('~').join('~0').split('/').join('~1')}`;

/** The entry of `widgets` the request names. */
const entryOf = (envelope, widgetId) => {
  const widgets = readOwn(envelope, 'widgets');
  if (!Array.isArray(widgets)) return undefined;
  return widgets.find((entry) => readOwn(entry, 'widgetId') === widgetId);
};

/** Sibling fields in `x-grout.order` and then in declaration order. */
const orderedFields = (schema) => {
  const properties = readOwn(schema, 'properties');
  if (!isPlainObject(properties)) return [];
  const requiredList = readOwn(schema, 'required');
  const required = new Set(
    Array.isArray(requiredList) ? requiredList.filter((name) => typeof name === 'string') : [],
  );
  return Object.keys(properties)
    .map((key, index) => {
      const subschema = readOwn(properties, key);
      const order = readOwn(readOwn(subschema, 'x-grout'), 'order');
      return {
        key,
        subschema,
        required: required.has(key),
        index,
        order: Number.isInteger(order) ? order : Number.POSITIVE_INFINITY,
      };
    })
    .sort((a, b) => (a.order === b.order ? a.index - b.index : a.order - b.order));
};

const fieldOf = (schema) => {
  const field = readOwn(readOwn(schema, 'x-grout'), 'field');
  return typeof field === 'string' ? field : null;
};

/**
 * The needs-attention derivation: required AND defaultless AND absent, all three.
 *
 * Each of the three conditions is expressed as its own local so that a defect can relax
 * exactly one of them and leave the other two standing. That is what keeps
 * `ignores-the-default` and `reports-optional-fields` separable rather than two spellings of
 * "reports too much".
 */
const derive = (config, schema, pointer, found) => {
  for (const { key, subschema, required } of orderedFields(schema)) {
    const childPointer = joinPointer(pointer, key);
    const stored = readOwn(config, key);

    // MIGRATE-041: absence is the key not being present ON THE OBJECT, as an own data
    // property. MIGRATE-042 is the same rule stated over the three values people get wrong.
    let present;
    if (defect === 'falsy-absence') {
      present = Boolean(stored);
    } else if (defect === 'inherited-key-presence') {
      present = isPlainObject(config) ? key in config : false;
    } else {
      present = hasOwnData(config, key) && stored !== undefined;
    }

    const hasDefault = defect === 'ignores-the-default' ? false : hasOwnData(subschema, 'default');
    const isRequired = defect === 'reports-optional-fields' ? true : required;

    if (isRequired && !hasDefault && !present) {
      found.push({ pointer: childPointer });
    }

    if (!present || defect === 'top-level-only') continue;

    // MIGRATE-043: descend into object groups and into each item of a repeatable group.
    const field = fieldOf(subschema);
    if (field === 'group' && isPlainObject(stored)) {
      derive(stored, subschema, childPointer, found);
    } else if (field === 'repeat' && Array.isArray(stored)) {
      const items = readOwn(subschema, 'items');
      for (let index = 0; index < stored.length; index += 1) {
        derive(stored[index], items, joinPointer(childPointer, index), found);
      }
    }
  }
  return found;
};

/**
 * The set of fields needing attention.
 *
 * MIGRATE-039's defect lives here rather than inside the walk: a host that reads a
 * declaration does not run the walk at all, which is exactly why it cancels every defect
 * inside it.
 */
const needsAttentionFor = (config, schema, entry) => {
  if (defect === 'reads-the-declaration') {
    const declared = readOwn(entry, 'needsAttention');
    if (Array.isArray(declared)) return declared;
    const inConfig = readOwn(config, 'needsAttention');
    if (Array.isArray(inConfig)) return inConfig;
  }
  return derive(config, schema, '', []);
};

/** Walk the chain: ascending, through the window, one applied entry per step. */
const runChain = (records, config, declared, target) => {
  const selected = records
    .filter((record) => {
      const version = readOwn(record, 'version');
      return Number.isInteger(version) && version > declared && version <= target;
    })
    .sort((a, b) => readOwn(a, 'version') - readOwn(b, 'version'));

  let current = config;
  let from = declared;
  const warnings = [];
  for (const record of selected) {
    const version = readOwn(record, 'version');
    const migrate = readOwn(record, 'migrate');
    if (typeof migrate === 'function') current = migrate(current);
    const entry = {
      kind: 'applied',
      fromVersion: from,
      toVersion: version,
      changelog: String(readOwn(record, 'changelog') ?? ''),
    };
    // MIGRATE-046 obliges the lossy flag alongside the changelog. `drops-lossy` omits it;
    // `silent-chain` throws the whole array away and therefore subsumes this one.
    if (defect !== 'drops-lossy') entry.lossy = readOwn(record, 'lossy') === true;
    warnings.push(entry);
    from = version;
  }
  return { config: current, warnings };
};

/** Resolve every records module the request names for this widget. */
const recordsFor = async (recordsModules, widgetId) => {
  const declared = readOwn(recordsModules, widgetId);
  const urls = Array.isArray(declared) ? declared : declared === undefined ? [] : [declared];
  const records = [];
  for (const url of urls) {
    // THE ARGUMENT IS AN EXPRESSION, NEVER A LITERAL. A literal specifier would be a module
    // written in this file and therefore one that has to be in the published tarball; an
    // expression can only resolve a value the tier sent, which is the corpus's own module.
    const resolved = await import(String(url));
    if (Array.isArray(resolved.records)) records.push(...resolved.records);
  }
  return records;
};

/**
 * The top-level values that break their field's `type: 'string'` or `enum` (FORM-055).
 *
 * DELIBERATELY NOT A SCHEMA VALIDATOR. It reads the two keywords the corpus's publish cases
 * use, at the top level, which is enough to make the conformant direction conformant on this
 * corpus and nothing more. A real host runs a full 2020-12 validator here; this file carries
 * no import, for the tarball reason above, and cannot.
 */
const invalidFor = (config, formSchema) => {
  const properties = readOwn(formSchema, 'properties');
  if (properties === undefined || properties === null || typeof properties !== 'object') return [];
  const found = [];
  for (const name of Object.keys(properties)) {
    if (!hasOwnData(config, name)) continue;
    const value = readOwn(config, name);
    const field = readOwn(properties, name);
    const allowed = readOwn(field, 'enum');
    const wrongType = readOwn(field, 'type') === 'string' && typeof value !== 'string';
    const outsideEnum = Array.isArray(allowed) && !allowed.includes(value);
    if (wrongType || outsideEnum) found.push({ pointer: `/${name}` });
  }
  return found;
};

const answer = async (request) => {
  const ask = readOwn(request, 'ask');
  const widgetId = readOwn(request, 'widgetId');
  const envelope = readOwn(request, 'envelope');
  const entry = entryOf(envelope, widgetId);
  const formSchema = readOwn(readOwn(request, 'formSchemas'), widgetId);

  // MIGRATE-013: the declared revision is the ENTRY's configVersion.
  // MIGRATE-014: the target is the form SCHEMA's.
  const fromTheEntry = readOwn(entry, 'configVersion');
  const fromTheSchema = readOwn(formSchema, 'configVersion');

  let declared = fromTheEntry;
  let target = fromTheSchema;
  if (defect === 'declared-from-the-schema') declared = fromTheSchema;
  if (defect === 'target-from-the-entry') target = fromTheEntry;

  if (ask === 'open') {
    const records = await recordsFor(readOwn(request, 'recordsModules'), widgetId);
    const walked = runChain(records, readOwn(entry, 'config'), declared, target);
    const opened = defect === 'opens-without-migrating' ? readOwn(entry, 'config') : walked.config;
    const holes = needsAttentionFor(opened, formSchema, entry);

    // MIGRATE-045: opening is NOT gated on a field needing attention. Opening is how the
    // hole gets filled, so a host that refuses has made the hole permanent.
    if (defect === 'gates-opening' && holes.length > 0) {
      return { outcome: 'refused', envelope: null, needsAttention: holes };
    }

    return {
      outcome: 'opened',
      config: opened,
      warnings: defect === 'silent-chain' ? [] : walked.warnings,
      declaredVersion: defect === 'stringifies-revisions' ? String(declared) : declared,
      targetVersion: defect === 'stringifies-revisions' ? String(target) : target,
      needsAttention: defect === 'opens-reporting-no-holes' ? [] : holes,
    };
  }

  // MIGRATE-038: the subject is the config the caller is asking about. `stale-subject` asks
  // about the document as it sits on disk instead, which is a different document.
  //
  // THE DEFECT IS SCOPED TO THE `needsAttention` ASK, AND THE SCOPE IS THE ARRANGEMENT.
  // Applied to `publish` as well it also fails MIGRATE-044 — the publish cases legitimately
  // edit the stored config, so deriving from the stored one refuses a clean publish — and
  // MIGRATE-044 would then have failed for a reason that is not about the gate at all. This
  // is the narrowness discipline this file's header describes, applied at the one place
  // where a rule relaxation could not be narrow on its own.
  const stored = readOwn(entry, 'config');
  const supplied = hasOwnData(request, 'config') ? readOwn(request, 'config') : stored;

  if (ask === 'needsAttention') {
    const subject = defect === 'stale-subject' ? stored : supplied;
    return { outcome: 'needsAttention', fields: needsAttentionFor(subject, formSchema, entry) };
  }

  if (ask === 'publish') {
    const subject = supplied;
    const holes = needsAttentionFor(subject, formSchema, entry);
    // FORM-055: the settings must satisfy the schema, not only be present.
    const invalid = defect === 'publishes-invalid-settings' ? [] : invalidFor(subject, formSchema);
    const refusing =
      defect === 'refuses-clean-publish' ||
      (defect !== 'publishes-anyway' && (holes.length > 0 || invalid.length > 0));

    if (refusing) {
      return {
        outcome: 'refused',
        // MIGRATE-044: a refusal writes NOTHING. `partial-write-on-refusal` is the defect
        // that turns a gate into advice — something is stored, the author sees it stored,
        // and the refusal reads as a warning.
        envelope: defect === 'partial-write-on-refusal' ? envelope : null,
        needsAttention: [...holes, ...invalid],
      };
    }

    const widgets = Array.isArray(readOwn(envelope, 'widgets')) ? envelope.widgets : [];
    return {
      outcome: 'published',
      envelope: {
        ...envelope,
        widgets: widgets.map((member) =>
          // The config and the revision move in ONE object literal, so there is no
          // intermediate state in which one has been written and the other has not.
          readOwn(member, 'widgetId') === widgetId
            ? { ...member, config: subject, configVersion: target }
            : member,
        ),
      },
    };
  }

  throw new Error(`unknown ask: ${JSON.stringify(ask)}`);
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
    process.stderr.write(`wrong-host authoring-adapter: stdin was not JSON: ${String(error)}\n`);
    process.exit(2);
  }

  answer(request).then(
    (value) => {
      // EVERY ANSWER EXITS 0, A REFUSAL INCLUDED. The exit code reports whether the ADAPTER
      // ran, not whether the answer was yes — and MIGRATE-044 makes a refusal the CORRECT
      // answer, so signalling it with a non-zero exit would have the tier read a conformant
      // host as a broken one and report cantTell on the requirement the refusal satisfies.
      // THE EXIT WAITS FOR THE DELIVERY: a piped stdout is asynchronous and `process.exit()`
      // discards the pending write queue, so an answer over the pipe buffer left here truncated
      // and `callAdapter` read it as a `json` fault, grading the whole family cantTell (review
      // CR-05; the measurement is at `packages/conformance/bin/host-cli.js` lines 32-37). A
      // completion callback rather than that file's hardened writer, because a fixture here may
      // carry no static import.
      process.stdout.write(JSON.stringify(value), () => process.exit(0));
    },
    (error) => {
      process.stderr.write(`wrong-host authoring-adapter: ${String(error)}\n`);
      process.exit(1);
    },
  );
});
