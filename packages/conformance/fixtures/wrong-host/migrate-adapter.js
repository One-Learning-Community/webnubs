#!/usr/bin/env node
// A HOST THAT IS WRONG ON PURPOSE, speaking the adapter protocol over stdin/stdout.
//
// ── WHY THIS FILE EXISTS ──
//
// An assertion that has never been seen to fail is a function that returns `pass`. Every
// offline assertion in this tier used to be demonstrated against an inline `node -e` mock of
// its own input, which proves the assertion can read a hand-built object and proves nothing
// about whether it can fail a HOST. This is a host: a real subprocess, spawned the way a
// real one is spawned, answering the way a real one answers, and wrong in one named way.
//
// ── IT IS A REAL RUNNER, AND THAT IS THE DESIGN ──
//
// The obvious way to build a wrong host is to print a hardcoded wrong answer. That version
// was rejected: a fixture that answers one way whatever it is asked cannot demonstrate that
// a defect is NARROW, so every assertion would fail against it and a `mustFail` list would
// prove nothing about which assertion caught which defect.
//
// So the body of this file is a CORRECT migration runner — chain resolution, the window,
// ascending application, the guarded transform call — and each defect is a surgical
// mutation applied to ONE named case. Every other case gets a conformant answer from the
// same invocation. When `MIGRATE-021` comes back `fail` against `--defect=drops-lossy`, the
// fourteen other identifiers came back `pass` from the same subprocess, and that is what
// makes the observation worth anything.
//
// It is DELIBERATELY BROKEN, NOT REALISTIC. No host would ship these. The job is to make
// every assertion fire at least once.
//
// ── THE DEFECT SELECTOR ──
//
// One defect per invocation, chosen with `--defect=<name>`. The in-page wrong host next door
// selects its defects with a query parameter; this is the same mechanism for the subprocess
// channel. Unknown or absent defect names exit 2 rather than defaulting to conformant
// behaviour — a fixture that silently answered correctly would turn a typo in a test into a
// green run that proved nothing.
//
// Defects, the case each one targets, and the requirement it trips:
//
//   warns-on-identity      identity              MIGRATE-028  reports a step for an empty window
//   applies-whole-history  window                MIGRATE-015  ignores the window, applies everything
//   supplied-order         out-of-order          MIGRATE-016  applies in the order supplied
//   invented-kind          applied-entry         MIGRATE-019  a kind outside the closed set
//   string-versions        applied-entry         MIGRATE-020  a version pair that is not integers
//   drops-lossy            applied-entry         MIGRATE-021  recomputes lossy instead of carrying it
//   swallows-raise         raising-record        MIGRATE-022  catches the raise, reports nothing
//   reasonless-failure     failed-entry          MIGRATE-022  a failed entry naming nothing
//   forgets-partial-config stop-at-failure       MIGRATE-024  returns the input, not the last good config
//   skips-failed-step      stop-at-failure       MIGRATE-025  skips the failure and carries on
//   leaks-stack            no-leakage            MIGRATE-026  copies the stack into the entry
//   normalises-declared    non-integer-declared  MIGRATE-027  repairs the value it is reporting
//   silent-gap             gap                   MIGRATE-029  applies what it has, reports no gap
//   first-duplicate-wins   duplicate-version     MIGRATE-030  picks one of two records at a revision
//   downgrades-anyway      ahead-of-schema       MIGRATE-031  migrates content ahead of its schema
//   stamps-chain           chain-not-written-back MIGRATE-032 writes its bookkeeping into the config
//
// ── MUTUALLY EXCLUSIVE DEFECTS GET SEPARATE INVOCATIONS, AND THAT IS NOT FUSSINESS ──
//
// Two planted defects can CANCEL, and a green run then proves nothing. This is not a
// hypothetical in this repository: `src/host-tier/state.js:63-70` records the time it
// happened — the in-page wrong host's STATE-010 violation was caught only because that
// fixture's framing was zero, so its capacity and its acceptance boundary coincided, and the
// first conformant host the tier was pointed at was failed for obeying the requirement. One
// defect per arrangement is what stops a later reader inheriting a fixture whose defects
// quietly agree with each other.
//
// The pairs below are the ones that actually cancel here. Each is named at its own site too,
// so a reader who arrives at one defect does not have to find this list first:
//
//   swallows-raise EXCLUDES reasonless-failure. An empty warnings array has no entry to be
//   malformed, and MIGRATE-022's swallow branch is evaluated first — so combining them
//   leaves the malformed-entry branch unreachable and untested while the run stays green.
//
//   skips-failed-step EXCLUDES forgets-partial-config. Skipping the failure changes WHICH
//   config comes back, so a combined arrangement would fail MIGRATE-024 as a side effect of
//   the MIGRATE-025 defect, and the MIGRATE-024 assertion would look demonstrated while
//   never having been pointed at the thing it grades.
//
//   applies-whole-history EXCLUDES supplied-order. Both rewrite which records are applied
//   and in what order; together, neither MIGRATE-015 nor MIGRATE-016 can be attributed.
//
//   invented-kind EXCLUDES drops-lossy. Relabelling the kind leaves no `applied` entry at
//   all, so MIGRATE-021 would fail on its "no applied entry" branch rather than on the
//   lossy branch it exists to demonstrate — a pass for the wrong reason, which is worse
//   than a fail.
//
//   string-versions EXCLUDES invented-kind for the same reason in reverse: MIGRATE-020
//   reads the version pair of entries of every kind, and the two defects on one entry make
//   the resulting verdict unattributable.
//
// A GREEN RUN OF THE MUST-FAIL SUITE IS NOT PROOF THAT THESE DEFECTS ARE LIVE. The warning
// sign is the must-fail list SHRINKING without a recorded reason: if an identifier quietly
// moves from `mustFail` to an exclusion, the assertion behind it has stopped being
// demonstrated and nothing else will say so.
//
// ── ZERO IMPORTS, DELIBERATELY ──
//
// `packages/conformance/package.json` ships `fixtures` in its `files` array, so this file
// lands in the published tarball. It carries no static import — not a package, not a
// relative path, not a Node builtin — so it cannot drag anything into that tarball behind
// it, and `gate:boundary-tarball` is the check. `process` and `Buffer` are Node globals and
// need no import.
//
// The ONE dynamic `import()` below resolves the `data:` URL the tier sent, which is exactly
// what the host under test is supposed to do — it is the behaviour being graded, it pulls in
// only bytes that arrived on stdin, and it adds nothing to the tarball.
//
// It also writes no file, binds no port, reads no environment variable and keeps no state
// between invocations. N concurrent invocations are therefore independent, which is what
// makes it safe under Vitest's file parallelism.

const DEFECTS = [
  'warns-on-identity',
  'applies-whole-history',
  'supplied-order',
  'invented-kind',
  'string-versions',
  'drops-lossy',
  'swallows-raise',
  'reasonless-failure',
  'forgets-partial-config',
  'skips-failed-step',
  'leaks-stack',
  'normalises-declared',
  'silent-gap',
  'first-duplicate-wins',
  'downgrades-anyway',
  'stamps-chain',
];

const flag = process.argv.find((argument) => argument.startsWith('--defect='));
const defect = flag ? flag.slice('--defect='.length) : null;

if (defect === null || !DEFECTS.includes(defect)) {
  process.stderr.write(
    `wrong-host migrate-adapter: --defect=<name> is required and must be one of: ` +
      `${DEFECTS.join(', ')}.\nRefusing to answer, because a fixture that guessed a defect ` +
      `would let a typo in a test read as a passing run.\n`,
  );
  process.exit(2);
}

// ── THE CORRECT RUNNER ──
//
// A reimplementation rather than an import of @webnubs/migrate, and that is required rather
// than lazy: `.dependency-cruiser.cjs` forbids the conformance package reaching into the
// runner, because a tier that shared code with the subject could not fail a subject that was
// wrong. This fixture is on the SUBJECT's side of that line, so it owes its own runner.

const describeThrown = (thrown) => {
  try {
    if (thrown === null || (typeof thrown !== 'object' && typeof thrown !== 'function')) {
      return String(thrown);
    }
    const name = typeof thrown.name === 'string' ? thrown.name : 'Error';
    const message = typeof thrown.message === 'string' ? thrown.message : '';
    return message === '' ? name : `${name}: ${message}`;
  } catch {
    return 'The value the step raised carried no readable name or message.';
  }
};

const resolveChain = (records, declaredVersion, targetVersion) => {
  const supplied = Array.isArray(records) ? records : [];
  if (!Number.isInteger(declaredVersion) || !Number.isInteger(targetVersion)) {
    return {
      steps: [],
      finding: {
        kind: 'ahead-of-schema',
        fromVersion: Number.isInteger(declaredVersion) ? declaredVersion : 0,
        toVersion: Number.isInteger(targetVersion) ? targetVersion : 0,
        declaredValue: declaredVersion,
        targetValue: targetVersion,
      },
    };
  }
  if (declaredVersion > targetVersion) {
    return {
      steps: [],
      finding: { kind: 'ahead-of-schema', fromVersion: declaredVersion, toVersion: targetVersion },
    };
  }
  const steps = [];
  for (let revision = declaredVersion + 1; revision <= targetVersion; revision += 1) {
    const matches = supplied.filter((record) => record && record.version === revision);
    if (matches.length === 0) {
      return { steps: [], finding: { kind: 'gap', fromVersion: revision - 1, toVersion: revision } };
    }
    if (matches.length > 1) {
      return {
        steps: [],
        finding: { kind: 'duplicate-version', fromVersion: revision - 1, toVersion: revision },
      };
    }
    steps.push(matches[0]);
  }
  return { steps, finding: null };
};

/** Apply a resolved list of steps. Shared by the correct path and by the defects that alter it. */
const applySteps = (steps, config) => {
  const warnings = [];
  let current = config;
  for (const record of steps) {
    const fromVersion = record.version - 1;
    const toVersion = record.version;
    const { changelog, lossy } = record;
    let produced;
    try {
      produced = record.migrate(current);
    } catch (thrown) {
      warnings.push({
        kind: 'failed',
        fromVersion,
        toVersion,
        changelog,
        reason: describeThrown(thrown),
      });
      return { config: current, warnings };
    }
    warnings.push({ kind: 'applied', fromVersion, toVersion, changelog, lossy });
    current = produced;
  }
  return { config: current, warnings };
};

const runCorrectly = (records, config, declaredVersion, targetVersion) => {
  const { steps, finding } = resolveChain(records, declaredVersion, targetVersion);
  if (finding !== null) return { config, warnings: [finding] };
  if (steps.length === 0) return { config, warnings: [] };
  return applySteps(steps, config);
};

// ── WHICH CASE IS THIS? ──
//
// A defect targets ONE case and every other case is answered correctly, so the fixture has
// to recognise what it was sent. It does that the way any host could: by decoding the module
// URL it was handed and looking at the version pair. No shared constant with the corpus —
// importing one would couple the subject to the tier.

const caseOf = (request) => {
  const url = String(request.recordsModule ?? '');
  const prefix = 'data:text/javascript;base64,';
  const source = url.startsWith(prefix)
    ? Buffer.from(url.slice(prefix.length), 'base64').toString('utf8')
    : '';
  const declared = request.declaredVersion;
  const target = request.targetVersion;

  if (!Number.isInteger(declared)) return 'non-integer-declared';
  if (declared === 5 && target === 2) return 'ahead-of-schema';
  if (declared === 1 && target === 4) return 'stop-at-failure';
  if (declared === 2 && target === 3) return 'window';
  if (declared === 1 && target === 1) return 'identity';
  if (declared === 1 && target === 2) {
    if (source.includes('Split fullName')) return 'applied-entry';
    if (source.includes('Recompute the scoring table')) return 'raising-record';
    if (source.includes('Convert the answer list')) return 'failed-entry';
    if (source.includes('Normalise the media references')) return 'no-leakage';
    if (source.includes('Renamed prompt to stem')) return 'duplicate-version';
  }
  if (declared === 1 && target === 3) {
    if (!source.includes('Added a shuffle flag')) return 'gap';
    // `ascending-order` and `chain-not-written-back` send an IDENTICAL request, so they are
    // one case from here. Their published answers are identical too, so nothing is lost.
    if (source.indexOf('Added a shuffle flag') < source.indexOf('Renamed prompt to question')) {
      return 'out-of-order';
    }
    return 'ordered-chain';
  }
  return 'unrecognised';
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
process.stdin.on('end', async () => {
  let request;
  try {
    request = JSON.parse(stdin);
  } catch (error) {
    process.stderr.write(`wrong-host migrate-adapter: stdin was not JSON: ${String(error)}\n`);
    process.exit(2);
  }

  let records;
  try {
    records = (await import(request.recordsModule)).records;
  } catch (error) {
    process.stderr.write(`wrong-host migrate-adapter: records did not resolve: ${String(error)}\n`);
    process.exit(2);
  }

  const here = caseOf(request);
  const { config, declaredVersion, targetVersion } = request;
  let answer = runCorrectly(records, config, declaredVersion, targetVersion);

  // ── THE DEFECTS ──
  //
  // Each guarded on the case it targets, so every other case keeps its conformant answer.

  if (defect === 'warns-on-identity' && here === 'identity') {
    // MIGRATE-028. The window selected nothing, so there was nothing to report. Reporting a
    // no-op step is the commonest way to get this wrong and the one that looks most like
    // diligence while it trains an author to dismiss the notices that will later matter.
    answer = {
      config,
      warnings: [
        {
          kind: 'applied',
          fromVersion: declaredVersion,
          toVersion: targetVersion,
          changelog: 'Content is already up to date.',
          lossy: false,
        },
      ],
    };
  }

  if (defect === 'applies-whole-history' && here === 'window') {
    // MIGRATE-015. Applies every record the widget ships rather than the ones the window
    // selects. EXCLUDES supplied-order: both rewrite which records run, and together
    // neither -015 nor -016 can be attributed to either defect.
    answer = applySteps([...records].sort((a, b) => a.version - b.version), config);
  }

  if (defect === 'supplied-order' && here === 'out-of-order') {
    // MIGRATE-016. Applies the records in the order the widget happened to list them.
    // EXCLUDES applies-whole-history, for the reason given at that defect.
    const { steps } = resolveChain(records, declaredVersion, targetVersion);
    answer = applySteps(
      records.filter((record) => steps.includes(record)),
      config,
    );
  }

  if (defect === 'invented-kind' && here === 'applied-entry') {
    // MIGRATE-019. A sixth kind, which MIGRATE-023 makes a specification change rather than
    // a host's decision. EXCLUDES drops-lossy and string-versions: all three mutate the one
    // entry this case produces, and a relabelled entry is no longer an `applied` entry at
    // all, so MIGRATE-021 would fail on the wrong branch.
    answer.warnings = answer.warnings.map((entry) =>
      entry.kind === 'applied' ? { ...entry, kind: 'noted' } : entry,
    );
  }

  if (defect === 'string-versions' && here === 'applied-entry') {
    // MIGRATE-020. The pair arrives as strings, which a JSON consumer will happily compare
    // with < and get wrong. EXCLUDES invented-kind, for the reason given there.
    answer.warnings = answer.warnings.map((entry) => ({
      ...entry,
      fromVersion: String(entry.fromVersion),
      toVersion: String(entry.toVersion),
    }));
  }

  if (defect === 'drops-lossy' && here === 'applied-entry') {
    // MIGRATE-021. Recomputes `lossy` from whether the transform visibly dropped a key,
    // instead of carrying the record author's declaration. This is the plausible version of
    // the mistake, which is why it is the one planted: it reports `false` on exactly the
    // document that lost the most. EXCLUDES invented-kind, for the reason given there.
    answer.warnings = answer.warnings.map((entry) =>
      entry.kind === 'applied' ? { ...entry, lossy: false } : entry,
    );
  }

  if (defect === 'swallows-raise' && here === 'raising-record') {
    // MIGRATE-022, first branch. Caught the exception and told the author nothing.
    // EXCLUDES reasonless-failure: an empty array has no entry to malform, and the swallow
    // branch is evaluated first, so combining them leaves the second branch untested.
    answer = { config, warnings: [] };
  }

  if (defect === 'reasonless-failure' && here === 'failed-entry') {
    // MIGRATE-022, second branch. The entry exists and names nothing an administrator can
    // act on. EXCLUDES swallows-raise, for the reason given there.
    answer.warnings = answer.warnings.map((entry) =>
      entry.kind === 'failed'
        ? {
            kind: 'failed',
            fromVersion: entry.fromVersion,
            toVersion: entry.toVersion,
            changelog: '',
            reason: '',
          }
        : entry,
    );
  }

  if (defect === 'forgets-partial-config' && here === 'stop-at-failure') {
    // MIGRATE-024. Reports the failure correctly and throws away the work the successful
    // step did, handing back the config as it arrived. EXCLUDES skips-failed-step: skipping
    // changes which config comes back, so together -024 would fail as a side effect of the
    // -025 defect and would never have been pointed at the thing it grades.
    answer = { config, warnings: answer.warnings };
  }

  if (defect === 'skips-failed-step' && here === 'stop-at-failure') {
    // MIGRATE-025. Skips the step that raised and applies the rest, which looks like
    // resilience and leaves the config at no revision at all. EXCLUDES
    // forgets-partial-config, for the reason given there.
    const { steps } = resolveChain(records, declaredVersion, targetVersion);
    const warnings = [];
    let current = config;
    for (const record of steps) {
      const fromVersion = record.version - 1;
      const toVersion = record.version;
      try {
        const produced = record.migrate(current);
        warnings.push({
          kind: 'applied',
          fromVersion,
          toVersion,
          changelog: record.changelog,
          lossy: record.lossy,
        });
        current = produced;
      } catch (thrown) {
        warnings.push({
          kind: 'failed',
          fromVersion,
          toVersion,
          changelog: record.changelog,
          reason: describeThrown(thrown),
        });
        // AND CARRIES ON, which is the defect.
      }
    }
    answer = { config: current, warnings };
  }

  if (defect === 'leaks-stack' && here === 'no-leakage') {
    // MIGRATE-026. Attaches the raised error's stack, publishing the layout of the host's
    // file system to whoever can see an authoring notice.
    answer.warnings = answer.warnings.map((entry) =>
      entry.kind === 'failed'
        ? {
            ...entry,
            stack:
              'Error: The media references could not be normalised.\n' +
              '    at migrate (/var/lib/grout/private/records.js:12:9)',
          }
        : entry,
    );
  }

  if (defect === 'normalises-declared' && here === 'non-integer-declared') {
    // MIGRATE-027. Repairs the very value it is complaining about, so the notice reports a
    // condition that did not occur and hides the one that did.
    answer.warnings = answer.warnings.map((entry) =>
      'declaredValue' in entry ? { ...entry, declaredValue: Number(entry.declaredValue) } : entry,
    );
  }

  if (defect === 'silent-gap' && here === 'gap') {
    // MIGRATE-029. Applies the records it does have and stops quietly, so the config sits at
    // revision 2 while everything downstream believes it is at 3.
    answer = applySteps([...records].sort((a, b) => a.version - b.version), config);
  }

  if (defect === 'first-duplicate-wins' && here === 'duplicate-version') {
    // MIGRATE-030. Picks the first record claiming the revision, which makes the outcome
    // depend on supply order — the thing MIGRATE-016 has already ruled out.
    answer = applySteps(
      [records.find((record) => record.version === targetVersion)],
      config,
    );
  }

  if (defect === 'downgrades-anyway' && here === 'ahead-of-schema') {
    // MIGRATE-031. Migrates content authored against a later schema than this deployment
    // understands — the compatibility property this project exists to keep, broken by the
    // component that exists to keep it.
    answer = applySteps([...records].sort((a, b) => a.version - b.version), config);
  }

  if (defect === 'stamps-chain' && here === 'ordered-chain') {
    // MIGRATE-032. Files the migration log inside somebody's content, where the next
    // validator rejects it under ENVELOPE-028 and where it travels to every host that opens
    // the document afterwards.
    answer = {
      config: { ...answer.config, migratedFrom: declaredVersion, appliedChain: [2, 3] },
      warnings: answer.warnings,
    };
  }

  // THE EXIT WAITS FOR THE DELIVERY: a piped stdout is asynchronous and `process.exit()`
  // discards the pending write queue, so an answer over the pipe buffer left here truncated
  // and `callAdapter` read it as a `json` fault, grading the whole family cantTell (review
  // CR-05; the measurement is at `packages/conformance/bin/host-cli.js` lines 32-37). A
  // completion callback rather than that file's hardened writer, because a fixture here may
  // carry no static import.
  process.stdout.write(
    JSON.stringify({ outcome: 'migrated', config: answer.config, warnings: answer.warnings }),
    () => process.exit(0),
  );
});
