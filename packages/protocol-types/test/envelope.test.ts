// The content envelope schema, pinned against a real fixture and against the
// specific ways an envelope is allowed to be wrong.
//
// Following the convention set by packages/spec-tools/test/extract.test.js: the
// valid case is a real file rather than an inline literal, there is one describe
// block per guarantee, and every negative assertion names the property the
// validator complained about rather than merely observing that validation
// failed. "It threw" passes for the wrong reason far too easily — an envelope
// missing `integrity` also has to fail *because of* `integrity`, or the test
// would keep passing after the requirement was deleted.
//
// Ajv is a devDependency of this package and never a runtime one. Install-time
// validation runs in Node, where `new Function` is safe; the browser-side
// validator is a different tool for CSP reasons (C-12).

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// Ajv 8 is CommonJS, and under `module: nodenext` TypeScript models a default
// import of a CommonJS module as the module namespace rather than as the thing
// the module exports — so a default import of either package below is callable
// at run time and not callable to the compiler. The two imports are therefore
// written differently, and neither shape is arbitrary:
//
//   - `Ajv2020` is a real named export of `ajv/dist/2020.js` (the dist file sets
//     `module.exports.Ajv2020`), so the named import needs no cast at all.
//   - `ajv-formats` exports only a default, so it takes one cast — to the
//     plugin's own published interface, not to `any`.
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import type { FormatsPlugin } from 'ajv-formats';
import type {
  AggregationPolicy,
  AssetAttribution,
  ContainerSlot,
  ContentEnvelope,
  GatingCondition,
  UnattemptedChildPolicy,
  WidgetReference,
} from '../src/envelope.js';

const addFormats = addFormatsModule as unknown as FormatsPlugin;

const HERE = import.meta.dirname;

const schema: object = JSON.parse(
  readFileSync(path.join(HERE, '..', 'schemas', 'content-envelope.schema.json'), 'utf8'),
);

const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);

/** The fixture, re-read per call so a mutation in one test cannot leak into another. */
function validEnvelope(): ContentEnvelope {
  return JSON.parse(
    readFileSync(path.join(HERE, 'fixtures', 'valid-envelope.json'), 'utf8'),
  ) as ContentEnvelope;
}

/**
 * Validate and return the errors, so an assertion can name the offending
 * property. Ajv reports the missing one in `params.missingProperty` and the
 * unexpected one in `params.additionalProperty`; both are asserted below rather
 * than matched against message text, which is Ajv's to change.
 */
function errorsFor(envelope: unknown): Array<Record<string, unknown>> {
  const ok = validate(envelope);
  expect(ok, 'expected this envelope to be rejected, but it validated').toBe(false);
  return (validate.errors ?? []) as unknown as Array<Record<string, unknown>>;
}

const missingProperties = (errors: Array<Record<string, unknown>>): string[] =>
  errors
    .filter((e) => e.keyword === 'required')
    .map((e) => (e.params as { missingProperty: string }).missingProperty);

const additionalProperties = (errors: Array<Record<string, unknown>>): string[] =>
  errors
    .filter((e) => e.keyword === 'additionalProperties')
    .map((e) => (e.params as { additionalProperty: string }).additionalProperty);

describe('the valid envelope fixture', () => {
  it('validates against the published schema', () => {
    const envelope = validEnvelope();
    const ok = validate(envelope);
    expect(validate.errors ?? [], 'the fixture must be valid content').toEqual([]);
    expect(ok).toBe(true);
  });

  it('gives its widgets identifiers that are not derivable from array position', () => {
    // ENVELOPE-008. The fixture demonstrates the property it is a fixture for:
    // reorder these two entries and neither identifier changes, because neither
    // one is `widget-0` / `widget-1`. The pattern below is the shape a
    // position-derived identifier takes — an optional word, then nothing but
    // digits — and the assertion is that no identifier here has it.
    const positional = /^[a-z]*[-_]?\d+$/i;
    const ids = validEnvelope().widgets.map((w) => w.widgetId);

    expect(ids).toEqual(['wg_7f3a9c', 'wg_c04e18']);
    ids.forEach((id, i) => {
      expect(id, 'a widgetId must not be derived from its index').not.toMatch(positional);
      expect(id, 'a widgetId must not be its index').not.toBe(String(i));
    });
  });
});

describe('ENVELOPE-002: a missing schemaVersion', () => {
  it('fails, and the error names schemaVersion', () => {
    const envelope = validEnvelope() as Partial<ContentEnvelope>;
    delete envelope.schemaVersion;
    expect(missingProperties(errorsFor(envelope))).toContain('schemaVersion');
  });

  it('fails when hand-edited to zero, because the version is a counting number', () => {
    const envelope = validEnvelope();
    envelope.schemaVersion = 0;
    const errors = errorsFor(envelope);
    expect(errors.map((e) => e.instancePath)).toContain('/schemaVersion');
  });
});

describe('ENVELOPE-006: a missing contentInstanceId', () => {
  it('fails, and the error names contentInstanceId', () => {
    const envelope = validEnvelope() as Partial<ContentEnvelope>;
    delete envelope.contentInstanceId;
    expect(missingProperties(errorsFor(envelope))).toContain('contentInstanceId');
  });
});

describe('ENVELOPE-016 / DIST-01: a widget module with no integrity hash', () => {
  it('fails, and the error names integrity', () => {
    const envelope = validEnvelope();
    delete (envelope.widgets[0]!.module as Partial<ContentEnvelope['widgets'][0]['module']>)
      .integrity;
    const errors = errorsFor(envelope);

    expect(
      missingProperties(errors),
      'the hash is required, not optional — optional integrity is no integrity',
    ).toContain('integrity');
    expect(errors.map((e) => e.instancePath)).toContain('/widgets/0/module');
  });
});

describe('ENVELOPE-029: the widget entry configVersion', () => {
  it('is required, and the error names configVersion on the offending entry', () => {
    // The migration chain reads this value as the declared version. If the
    // schema does not require it, an entry can reach the runner with no chain
    // to resolve — and the runner's only honest answer is then a guess.
    const envelope = validEnvelope();
    delete (envelope.widgets[0] as Partial<ContentEnvelope['widgets'][0]>).configVersion;
    const errors = errorsFor(envelope);

    expect(missingProperties(errors)).toContain('configVersion');
    expect(errors.map((e) => e.instancePath)).toContain('/widgets/0');
  });

  it('fails at zero, because the version is a counting number', () => {
    const envelope = validEnvelope();
    envelope.widgets[0]!.configVersion = 0;
    expect(errorsFor(envelope).map((e) => e.instancePath)).toContain('/widgets/0/configVersion');
  });

  it('fails when it is not an integer', () => {
    // An integer has a predecessor and a successor and nothing else. A chain
    // resolved against `1.5` — or against a range spelled as a string — has no
    // answer, which is the same argument ENVELOPE-003 makes for schemaVersion.
    const envelope = validEnvelope();
    envelope.widgets[0]!.configVersion = 1.5;
    expect(errorsFor(envelope).map((e) => e.instancePath)).toContain('/widgets/0/configVersion');

    const stringly = validEnvelope() as ContentEnvelope & {
      widgets: Array<{ configVersion: unknown }>;
    };
    stringly.widgets[0]!.configVersion = '>=1 <2';
    expect(errorsFor(stringly).map((e) => e.instancePath)).toContain('/widgets/0/configVersion');
  });

  it('is per widget, and the fixture holds two entries at different revisions', () => {
    // The fixture demonstrates the property it is a fixture for: one envelope,
    // two vendors, two config-schema revisions. A single top-level integer
    // could only describe one of these entries and would be wrong about the
    // other, which is why the field sits here rather than beside schemaVersion.
    const envelope = validEnvelope();
    const versions = envelope.widgets.map((w) => w.configVersion);

    expect(versions).toEqual([3, 1]);
    expect(new Set(versions).size, 'the two entries must not share a revision').toBe(2);
    expect(
      envelope.schemaVersion,
      'the envelope-format revision is a different fact and is unmoved by either',
    ).toBe(1);
  });
});

describe('ENVELOPE-027: a positional property', () => {
  it('is rejected on a widget entry rather than ignored', () => {
    const envelope = validEnvelope() as ContentEnvelope & { widgets: Array<{ index?: number }> };
    envelope.widgets[0]!.index = 0;
    expect(
      additionalProperties(errorsFor(envelope)),
      'additionalProperties must be false, so an added positional field fails rather than being dropped',
    ).toContain('index');
  });

  it('is rejected at the top level of the envelope too', () => {
    const envelope = validEnvelope() as ContentEnvelope & { order?: string[] };
    envelope.order = ['wg_c04e18', 'wg_7f3a9c'];
    expect(additionalProperties(errorsFor(envelope))).toContain('order');
  });
});

describe('ENVELOPE-030: the asset attribution join key', () => {
  it('rejects an attribution entry that names no asset', () => {
    // Without `source` an attribution record and an asset reference share no
    // join key, so the cross-check the requirement exists to enable has
    // nothing to match on.
    const envelope = validEnvelope();
    delete (envelope.metadata!.assets![0] as Partial<AssetAttribution>).source;
    const errors = errorsFor(envelope);

    expect(missingProperties(errors)).toContain('source');
    expect(errors.map((e) => e.instancePath)).toContain('/metadata/assets/0');
  });

  it('rejects a source that is not an absolute https URL', () => {
    // The scheme is pinned so that an entry cannot attribute a script-URL or
    // data: asset and thereby satisfy the cross-check against a reference that
    // should never have been in the content.
    //
    // The scheme and the rest of each vector are held apart and joined here
    // rather than written as whole literals. `no-script-url` would flag the
    // first row, and this repository carries no eslint-disable comments; the
    // rule guards against a script URL being *used*, and this row exists to
    // prove one is refused.
    const byScheme = [
      ['javascript', 'alert(1)'],
      ['data', 'image/svg+xml;base64,PHN2Zy8+'],
      ['http', '//assets.example.org/derivatives/tangent-line.svg'],
    ].map(([scheme, rest]) => `${scheme}:${rest}`);

    const envelope = validEnvelope();

    for (const bad of [
      ...byScheme,
      '//assets.example.org/derivatives/tangent-line.svg',
      '/derivatives/tangent-line.svg',
    ]) {
      const candidate = validEnvelope();
      candidate.metadata!.assets![0]!.source = bad;
      expect(
        errorsFor(candidate).map((e) => e.instancePath),
        `${bad} must not be accepted as an asset source`,
      ).toContain('/metadata/assets/0/source');
    }

    // The control: the fixture's own value is accepted, so the assertions
    // above fail on the scheme rather than on the property being unusable.
    expect(validate(envelope)).toBe(true);
  });

  it('leaves the rest of the attribution model optional and closed', () => {
    // The second fixture entry carries source alone and is valid — the model
    // can still grow. What it cannot do is grow by accident: an unreserved
    // name is rejected rather than ignored.
    const envelope = validEnvelope();
    expect(Object.keys(envelope.metadata!.assets![1]!)).toEqual(['source']);
    expect(validate(envelope)).toBe(true);

    const extended = validEnvelope() as ContentEnvelope & {
      metadata: { assets: Array<{ attribution?: string }> };
    };
    extended.metadata.assets[1]!.attribution = 'CC-BY-4.0, M. Okonkwo';
    expect(additionalProperties(errorsFor(extended))).toContain('attribution');
  });
});

describe('ENVELOPE-023: an unrecognised capability name', () => {
  it('validates, because requiredCapabilities is an open set', () => {
    // This is the invariant the capability-set promotion decision rests on, and
    // it is the one a future contributor is most likely to break: adding an
    // `enum` of known capability names to the schema looks like tightening and
    // is in fact a forward-compatibility break. Today's schema must not reject
    // tomorrow's content. Refusal is the host's job at render time
    // (ENVELOPE-021, ENVELOPE-024), never the validator's.
    const envelope = validEnvelope();
    envelope.requiredCapabilities = ['math', 'holographic-projection'];

    const ok = validate(envelope);
    expect(
      validate.errors ?? [],
      'a capability name the schema has never heard of is structurally valid content',
    ).toEqual([]);
    expect(ok).toBe(true);
  });

  it('is still rejected if it is not a string at all', () => {
    const envelope = validEnvelope() as Omit<ContentEnvelope, 'requiredCapabilities'> & {
      requiredCapabilities: unknown[];
    };
    envelope.requiredCapabilities = [{ name: 'math' }];
    expect(errorsFor(envelope).map((e) => e.instancePath)).toContain('/requiredCapabilities/0');
  });
});

// ---------------------------------------------------------------------------
// §11 — a container's structure on the container's own widget entry.
//
// The rejection cases come first, and they come first on purpose. A schema
// change that only adds acceptance tests goes green with `additionalProperties`
// deleted, which is the one edit this file exists to make impossible: the root
// $comment says the closure is what makes ENVELOPE-027 enforceable, and a
// closure nothing tests is a comment. Every new object below therefore has a
// rejection test before it has an acceptance test.
// ---------------------------------------------------------------------------

/**
 * ENVELOPE-033: the closed set, as the schema must spell it.
 *
 * Annotated with the published union rather than left to inference, so a member
 * dropped from `AggregationPolicy` stops this file compiling instead of leaving
 * the assertions below comparing one copy of a list against another.
 */
const AGGREGATION_POLICIES: AggregationPolicy[] = ['mean', 'weighted', 'all-or-nothing', 'best-of'];

/** ENVELOPE-034: its own closed set, on its own key. */
const UNATTEMPTED_CHILD_POLICIES: UnattemptedChildPolicy[] = [
  'exclude-from-denominator',
  'count-as-zero',
];

/**
 * Every member of `AggregationPolicy`, proved exhaustive by the compiler.
 *
 * A `Record` over the union has to name every member — a missing key is an
 * error, and a key that is not a member is an error — so this literal is set
 * equality with the union in both directions, which a plain array of values
 * cannot be. Its keys are then compared with the schema's `enum` at run time,
 * which closes the loop between the two published artefacts.
 */
const AGGREGATION_UNION: Record<AggregationPolicy, true> = {
  mean: true,
  weighted: true,
  'all-or-nothing': true,
  'best-of': true,
};

/** The same proof for the second policy's union. */
const UNATTEMPTED_CHILD_UNION: Record<UnattemptedChildPolicy, true> = {
  'exclude-from-denominator': true,
  'count-as-zero': true,
};

/** The published types, as source text — see the note in the enum-agreement test. */
const envelopeSource: string = readFileSync(path.join(HERE, '..', 'src', 'envelope.ts'), 'utf8');

/**
 * The string-literal members of an exported union in `src/envelope.ts`, in
 * declaration order.
 *
 * Throws rather than returning nothing when the union is not found, because a
 * renamed type must fail here loudly instead of quietly comparing an empty list
 * against an empty list.
 */
function unionMembersOf(name: string): string[] {
  const declaration = new RegExp(`export type ${name} =([^;]+);`).exec(envelopeSource);
  expect(declaration, `src/envelope.ts declares no exported union named ${name}`).not.toBeNull();
  return [...declaration![1]!.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
}

/** Reach into the parsed schema without spraying a cast across every assertion. */
function schemaAt(...path: string[]): unknown {
  let node: unknown = schema;
  for (const key of path) node = (node as Record<string, unknown>)[key];
  return node;
}

/**
 * The dependent keys Ajv reports as missing.
 *
 * `dependentRequired` is a different keyword from `required` and Ajv reports it
 * as one, so the helper above would filter these out and the assertion would
 * pass by selecting nothing — which is the failure mode this repository's
 * test-selector gate exists to convert elsewhere.
 */
const missingDependencies = (errors: Array<Record<string, unknown>>): string[] =>
  errors
    .filter((e) => e.keyword === 'dependentRequired')
    .map((e) => (e.params as { missingProperty: string }).missingProperty);

/**
 * A container entry: the two fixture widgets, in two named slots, under a
 * declared pair of policies and one gate.
 *
 * Built here rather than as a second fixture file so that the document under
 * test is the real fixture plus the entry being specified. A separate container
 * fixture would be a second document free to drift from the first, and a drift
 * no test in this file could see.
 */
function containerEntry(): WidgetReference {
  return {
    widgetId: 'wg_2b81df',
    module: {
      url: 'https://cdn.example.org/@acme/container/1.0.0/container.js',
      integrity: 'sha384-+P6oj/Vzf2SdsW0CE2At0OYy6Sh9xOXVK6C+Q6VNLVOE3eVcabFJMPsx6ZPAKdlL',
    },
    config: { presentation: 'stepper' },
    configVersion: 1,
    slots: [
      { slotId: 'recall', childWidgetId: 'wg_7f3a9c', label: 'Recall the derivative' },
      { slotId: 'apply', childWidgetId: 'wg_c04e18', label: 'Identify a prime' },
    ],
    aggregationPolicy: 'mean',
    unattemptedChildPolicy: 'exclude-from-denominator',
    gates: [{ slotId: 'apply', observedSlotId: 'recall', aspect: 'responded', equals: true }],
  };
}

/**
 * The fixture with a container appended as a third entry, at `/widgets/2`.
 *
 * `containerEntry` is annotated `WidgetReference` rather than cast into one, so
 * the container literal above is checked against the published type on the way
 * in. If the type and the schema ever stop agreeing — a member renamed, a
 * policy value dropped from a union — this stops compiling, which is the point
 * of publishing the two beside each other.
 */
function containerEnvelope(): ContentEnvelope {
  const envelope = validEnvelope();
  envelope.widgets.push(containerEntry());
  return envelope;
}

/** The container entry of an envelope built by {@link containerEnvelope}. */
function containerOf(envelope: ContentEnvelope): Record<string, unknown> {
  return envelope.widgets[2] as unknown as Record<string, unknown>;
}

/** The slot records of that container. */
function slotsOf(envelope: ContentEnvelope): Array<Record<string, unknown>> {
  return containerOf(envelope).slots as Array<Record<string, unknown>>;
}

/** The gating conditions of that container. */
function gatesOf(envelope: ContentEnvelope): Array<Record<string, unknown>> {
  return containerOf(envelope).gates as Array<Record<string, unknown>>;
}

describe('ENVELOPE-028: the closure survives the container keys', () => {
  it('leaves every object schema in the file closed', () => {
    // The walker, as a test rather than as a one-off command. Widening a closed
    // set by naming keys keeps the guarantee; setting additionalProperties to
    // true buys the same content acceptance and trades the guarantee away. This
    // asserts nobody took the second road — here, or in any object added later.
    const open: string[] = [];
    const walk = (node: unknown, at: string): void => {
      if (node === null || typeof node !== 'object') return;
      const record = node as Record<string, unknown>;
      if (record.type === 'object' && record.additionalProperties !== false) open.push(at);
      for (const key of Object.keys(record)) walk(record[key], `${at}/${key}`);
    };
    walk(schema, '#');
    expect(open, 'every object schema must carry additionalProperties: false').toEqual([]);
  });

  it('still rejects an unknown property on a container entry', () => {
    // ENVELOPE-027's guarantee, restated at the entry this change touched. A
    // positional index on a container is the exact field §10's note forbids.
    const envelope = containerEnvelope();
    containerOf(envelope).index = 2;
    expect(additionalProperties(errorsFor(envelope))).toContain('index');
  });

  it('rejects an unknown property inside a slot record', () => {
    const envelope = containerEnvelope();
    slotsOf(envelope)[0]!.order = 0;
    const errors = errorsFor(envelope);
    expect(additionalProperties(errors)).toContain('order');
    expect(errors.map((e) => e.instancePath)).toContain('/widgets/2/slots/0');
  });

  it('rejects an unknown property inside a gating condition', () => {
    // UI-SPEC GT-3 behind it: a condition carries a sibling, an
    // aspect and a value. A `reason` string here would carry a sibling's state
    // further than the grammar says it may, and would do it looking harmless.
    const envelope = containerEnvelope();
    gatesOf(envelope)[0]!.reason = 'answer the first question first';
    const errors = errorsFor(envelope);
    expect(additionalProperties(errors)).toContain('reason');
    expect(errors.map((e) => e.instancePath)).toContain('/widgets/2/gates/0');
  });
});

describe('ENVELOPE-033: the aggregation policy is a closed set', () => {
  it('rejects a value outside it, and the error names the property', () => {
    // A policy name a host has never heard of, reaching a host's
    // switch, is a silent wrong answer. Refused here it is a loud one.
    const envelope = containerEnvelope();
    containerOf(envelope).aggregationPolicy = 'median';
    const errors = errorsFor(envelope);
    expect(errors.map((e) => e.instancePath)).toContain('/widgets/2/aggregationPolicy');
    expect(errors.map((e) => e.keyword)).toContain('enum');
  });

  it('accepts every member of the set the specification names', () => {
    for (const policy of AGGREGATION_POLICIES) {
      const envelope = containerEnvelope();
      containerOf(envelope).aggregationPolicy = policy;
      expect(validate(envelope), `${policy} is named by ENVELOPE-033`).toBe(true);
    }
  });

  it('is a set the schema closes, where requiredCapabilities is one it leaves open', () => {
    // The contrast case, asserted rather than described. requiredCapabilities
    // has no enum on purpose — a capability name is refused by the host at
    // render time, so closing it would make today's schema reject tomorrow's
    // content. CONTAINER-008 names a closed set, so the opposite answer is
    // right here, and the two are not in tension.
    expect(schemaAt('$defs', 'widgetReference', 'properties', 'aggregationPolicy', 'enum')).toEqual(
      AGGREGATION_POLICIES,
    );
    expect(
      schemaAt('$defs', 'widgetReference', 'properties', 'unattemptedChildPolicy', 'enum'),
    ).toEqual(UNATTEMPTED_CHILD_POLICIES);
    expect(
      schemaAt('properties', 'requiredCapabilities', 'items', 'enum'),
      'requiredCapabilities must stay open',
    ).toBeUndefined();
  });
});

describe('ENVELOPE-034: the unattempted-child policy is its own key', () => {
  it('rejects a value outside its own closed set', () => {
    const envelope = containerEnvelope();
    containerOf(envelope).unattemptedChildPolicy = 'lenient';
    expect(errorsFor(envelope).map((e) => e.instancePath)).toContain(
      '/widgets/2/unattemptedChildPolicy',
    );
  });

  it('accepts both of its named values', () => {
    for (const policy of UNATTEMPTED_CHILD_POLICIES) {
      const envelope = containerEnvelope();
      containerOf(envelope).unattemptedChildPolicy = policy;
      expect(validate(envelope), `${policy} is named by ENVELOPE-034`).toBe(true);
    }
  });

  it('is separate from the aggregation policy: neither key implies the other', () => {
    // CONTAINER-011 requires its own configuration key, separate from the
    // aggregation policy key. Folding them together would multiply
    // CONTAINER-008's set by two and lose the ability to say "mean" without
    // also having answered the second question.
    const withAggregationOnly = validEnvelope();
    (withAggregationOnly.widgets[0] as unknown as Record<string, unknown>).aggregationPolicy =
      'best-of';
    expect(validate(withAggregationOnly)).toBe(true);

    const withUnattemptedOnly = validEnvelope();
    (withUnattemptedOnly.widgets[0] as unknown as Record<string, unknown>).unattemptedChildPolicy =
      'count-as-zero';
    expect(validate(withUnattemptedOnly)).toBe(true);
  });

  it('is required, with the aggregation policy, on any entry that carries slots', () => {
    // The exact conditional ENVELOPE-033 and ENVELOPE-034 state — "an entry of
    // widgets that carries a slots property MUST also carry" — and not an
    // approximation of it. Both keys hang off `slots`; neither hangs off the
    // other, which is what the case above and this one together say.
    const noAggregation = containerEnvelope();
    delete containerOf(noAggregation).aggregationPolicy;
    const first = errorsFor(noAggregation);
    expect(missingDependencies(first)).toContain('aggregationPolicy');
    expect(first.map((e) => e.instancePath)).toContain('/widgets/2');

    const noUnattempted = containerEnvelope();
    delete containerOf(noUnattempted).unattemptedChildPolicy;
    expect(missingDependencies(errorsFor(noUnattempted))).toContain('unattemptedChildPolicy');
  });
});

describe('ENVELOPE-031: the slot list', () => {
  it('rejects a slot record with no stable identifier', () => {
    const envelope = containerEnvelope();
    delete slotsOf(envelope)[0]!.slotId;
    const errors = errorsFor(envelope);
    expect(missingProperties(errors)).toContain('slotId');
    expect(errors.map((e) => e.instancePath)).toContain('/widgets/2/slots/0');
  });

  it('rejects a slot record that names no child', () => {
    const envelope = containerEnvelope();
    delete slotsOf(envelope)[1]!.childWidgetId;
    expect(missingProperties(errorsFor(envelope))).toContain('childWidgetId');
  });

  it('rejects an empty slotId, because an identifier nothing can be is not stable', () => {
    const envelope = containerEnvelope();
    slotsOf(envelope)[0]!.slotId = '';
    expect(errorsFor(envelope).map((e) => e.instancePath)).toContain('/widgets/2/slots/0/slotId');
  });

  it('accepts a container that carries the whole structure', () => {
    const envelope = containerEnvelope();
    const ok = validate(envelope);
    expect(validate.errors ?? [], 'content satisfying CONTAINER-008 must validate').toEqual([]);
    expect(ok).toBe(true);
  });

  it('accepts a slots array that is present and empty, which is a different fact', () => {
    // An absent `slots` is an ordinary widget. A present and empty `slots` is a
    // container that composes nothing yet — a legitimate intermediate state in
    // an authoring tool. Collapsing the two would make "the author has not
    // finished" indistinguishable from "this is not a container", and a host
    // renders the two differently. The distinction is carried by the key's
    // presence, so it is a fact about the document rather than a convention.
    const envelope = containerEnvelope();
    const container = containerOf(envelope);
    container.slots = [];
    container.gates = [];
    expect(validate(envelope)).toBe(true);
    expect(Object.hasOwn(container, 'slots')).toBe(true);
    expect(Object.hasOwn(envelope.widgets[0]!, 'slots'), 'a leaf carries no slots').toBe(false);
  });

  it('carries the authored order in the document, and it survives a parse round trip', () => {
    // The list is an array and not an object keyed by slotId, because no JSON
    // parser guarantees key-iteration order and the order is one of the three
    // things the container contract needs from the envelope. Reordering these
    // reorders a presentation; it renames nothing, so it moves no learner's
    // state.
    const envelope = containerEnvelope();
    const authored = slotsOf(envelope).map((s) => s.slotId);
    expect(authored).toEqual(['recall', 'apply']);

    const round = JSON.parse(JSON.stringify(envelope)) as ContentEnvelope;
    expect(
      slotsOf(round).map((s) => s.slotId),
      'the order is a fact about the document',
    ).toEqual(authored);
    expect(validate(round)).toBe(true);
  });
});

describe('ENVELOPE-032: the slot label', () => {
  it('is required on every slot, not optional', () => {
    // ENVELOPE-016's argument, one level up: an optional label is omitted by
    // exactly the tools whose content most needs one, and the ordinal fallback
    // — "step two of five" — then becomes the normal case rather than the
    // degraded one. The name is per-placement, and nothing else in this
    // protocol carries a per-placement name.
    const envelope = containerEnvelope();
    delete slotsOf(envelope)[0]!.label;
    const errors = errorsFor(envelope);
    expect(missingProperties(errors)).toContain('label');
    expect(errors.map((e) => e.instancePath)).toContain('/widgets/2/slots/0');
  });

  it('rejects an empty label, because a name that says nothing is the fallback again', () => {
    const envelope = containerEnvelope();
    slotsOf(envelope)[1]!.label = '';
    expect(errorsFor(envelope).map((e) => e.instancePath)).toContain('/widgets/2/slots/1/label');
  });
});

describe('ENVELOPE-035: the gating condition grammar', () => {
  it('requires all four of its fields', () => {
    for (const field of ['slotId', 'observedSlotId', 'aspect', 'equals']) {
      const envelope = containerEnvelope();
      delete gatesOf(envelope)[0]![field];
      expect(missingProperties(errorsFor(envelope)), `${field} is required`).toContain(field);
    }
  });

  it('accepts a string, a number, a boolean or null as the compared value', () => {
    for (const value of ['answered', 3, true, false, null]) {
      const envelope = containerEnvelope();
      gatesOf(envelope)[0]!.equals = value;
      expect(validate(envelope), `${JSON.stringify(value)} is a scalar`).toBe(true);
    }
  });

  it('rejects a compared value that is not a scalar, because the grammar has no nesting', () => {
    // One sibling, one aspect, one value, compared for equality. No operators,
    // no negation, no combinators — which is what lets a validator check the
    // whole grammar exhaustively. An object or an array here is the first step
    // towards an expression, and an expression in content is the back door §2
    // holds shut.
    for (const value of [{ any: ['a', 'b'] }, ['a']]) {
      const envelope = containerEnvelope();
      gatesOf(envelope)[0]!.equals = value;
      expect(errorsFor(envelope).map((e) => e.instancePath)).toContain('/widgets/2/gates/0/equals');
    }
  });

  it('accepts an aspect name this schema has never heard of', () => {
    // CONTAINER-019 makes the observable set a thing the HOST publishes, so it
    // is host surface and not envelope surface. An enum here would be a second
    // copy of a list that lives in 09-container.md, free to drift from it and
    // wrong the moment a host publishes one more aspect. Checking that an
    // aspect is actually observable belongs to packages/content-validate, and
    // refusing an unobservable one at render time belongs to the host.
    const envelope = containerEnvelope();
    gatesOf(envelope)[0]!.aspect = 'holographically-projected';
    expect(validate(envelope)).toBe(true);
  });

  it('still rejects an aspect that is not a non-empty string', () => {
    const envelope = containerEnvelope();
    gatesOf(envelope)[0]!.aspect = '';
    expect(errorsFor(envelope).map((e) => e.instancePath)).toContain('/widgets/2/gates/0/aspect');
  });
});

describe('a leaf widget entry is unchanged by any of this', () => {
  it('still validates carrying exactly the four properties it always carried', () => {
    // The regression case, and the reason it is written at all: the
    // container keys go on the container's own entry, so nothing about a widget
    // that holds no other widget may have moved.
    const envelope = validEnvelope();
    expect(Object.keys(envelope.widgets[0]!)).toEqual([
      'widgetId',
      'module',
      'config',
      'configVersion',
    ]);
    expect(validate(envelope)).toBe(true);
  });

  it('is still required to carry all four, and required to carry no container key', () => {
    expect(schemaAt('$defs', 'widgetReference', 'required')).toEqual([
      'widgetId',
      'module',
      'config',
      'configVersion',
    ]);
  });

  it('still type-checks as a WidgetReference with exactly its four properties', () => {
    // The type-level regression case, and it is what the union below has to
    // leave untouched. This literal is annotated, not cast, so it compiles only
    // while a four-key entry still matches `WidgetReferenceLeafHalf` — the arm
    // whose three container members are `?: undefined`. Splitting the type to
    // say the schema's `dependentRequired` must not make a leaf entry harder to
    // write, because a leaf is most of them. Note what this file can and cannot
    // prove: `tsc -b` does not reach `test/`, so the annotation is checked in an
    // editor and by a consumer's own build, not by `pnpm typecheck`. The running
    // proof of the same fact is the `?:` assertion in the mirror test below.
    const leaf: WidgetReference = {
      widgetId: 'wg_7f3a9c',
      module: {
        url: 'https://cdn.example.org/@acme/flashcard/2.1.0/flashcard.js',
        integrity: 'sha384-kUgs3R4fIWDVdA5obQFiYTuU1mXXtSa+bW7PZzk0JqwX82NxXcNsri5SJI45jP53',
      },
      config: { front: 'What is the derivative of $x^2$?', back: '$2x$' },
      configVersion: 3,
    };

    expect(Object.keys(leaf)).toEqual(['widgetId', 'module', 'config', 'configVersion']);
    expect(leaf.slots, 'a leaf carries no slot list, and undefined is not []').toBeUndefined();
    expect(leaf.aggregationPolicy).toBeUndefined();
    expect(leaf.unattemptedChildPolicy).toBeUndefined();
    expect(leaf.gates).toBeUndefined();
  });
});

describe('the published type says the same thing the published schema says', () => {
  it('gives each schema enum a union with the same members in the same order', () => {
    // Read out of the source text rather than inferred from the values above,
    // and that is not belt-and-braces. `pnpm typecheck` is `tsc -b`, whose
    // project graph reaches `packages/protocol-types/src` and NOT this
    // directory — so every type annotation in this file is stripped by Vitest
    // and checked by nobody. A member added to `AggregationPolicy` and to
    // nothing else would leave the compile-time assertions here green because
    // they never compile. This one reads the declaration and fails.
    expect(unionMembersOf('AggregationPolicy')).toEqual(
      schemaAt('$defs', 'widgetReference', 'properties', 'aggregationPolicy', 'enum'),
    );
    expect(unionMembersOf('UnattemptedChildPolicy')).toEqual(
      schemaAt('$defs', 'widgetReference', 'properties', 'unattemptedChildPolicy', 'enum'),
    );

    // The literals above are the same lists once more, so a drift that somehow
    // reached only one of the three surfaces still has somewhere to fail.
    expect(Object.keys(AGGREGATION_UNION)).toEqual(unionMembersOf('AggregationPolicy'));
    expect(Object.keys(UNATTEMPTED_CHILD_UNION)).toEqual(unionMembersOf('UnattemptedChildPolicy'));
  });

  it('makes a host switch over either policy exhaustive at compile time', () => {
    // The reason the union is closed at all. Every arm returns, and the
    // fallthrough assigns to `never` — so a member added to AggregationPolicy
    // without an arm here stops compiling. A host's aggregate-score switch
    // relies on exactly this, and the alternative is discovering the gap when a
    // learner's score comes back wrong.
    const denominatorFor = (policy: AggregationPolicy, unattempted: UnattemptedChildPolicy) => {
      const counted = unattempted === 'count-as-zero';
      switch (policy) {
        case 'mean':
          return counted ? 'all children' : 'attempted children';
        case 'weighted':
          return counted ? 'all weights' : 'attempted weights';
        case 'all-or-nothing':
          return 'every child, or none';
        case 'best-of':
          return 'the best single child';
        default: {
          const unreachable: never = policy;
          return unreachable;
        }
      }
    };

    expect(AGGREGATION_POLICIES.map((p) => denominatorFor(p, 'count-as-zero'))).toEqual([
      'all children',
      'all weights',
      'every child, or none',
      'the best single child',
    ]);
    expect(denominatorFor('mean', 'exclude-from-denominator')).toBe('attempted children');
  });

  it('mirrors the schema property for property, name for name', () => {
    // The schema is the source of truth, so the direction that matters is
    // schema → type: a property added there and forgotten here would ship a
    // type that quietly says less than the artefact it documents.
    const properties = schemaAt('$defs', 'widgetReference', 'properties') as Record<
      string,
      unknown
    >;
    const container = Object.keys(properties).filter(
      (k) => !['widgetId', 'module', 'config', 'configVersion'].includes(k),
    );
    // `tokens` (ENVELOPE-036, §12) is not a container key: any entry may carry it. It is
    // listed here because this check is every optional key beyond the four every entry has.
    expect(container).toEqual([
      'slots',
      'aggregationPolicy',
      'unattemptedChildPolicy',
      'gates',
      'tokens',
    ]);

    for (const key of container) {
      // `?:` SOMEWHERE IN THE SOURCE, which is what keeps a four-key leaf entry
      // assignable to WidgetReference — the running proof behind the leaf case
      // above, whose annotation `tsc -b` does not reach. For the three members
      // the schema's `dependentRequired` binds together, the `?:` now lives on
      // `WidgetReferenceLeafHalf` as `?: undefined`; `gates` is unconditioned
      // and carries its own.
      expect(envelopeSource, `the type is missing the schema property ${key}`).toContain(
        `${key}?:`,
      );
    }

    // ── AND THE CONDITIONAL THE SCHEMA STATES IS STATED IN THE TYPE ──
    //
    // `dependentRequired: {slots: [aggregationPolicy, unattemptedChildPolicy]}` is
    // the one thing about this record that a bag of independently optional keys
    // cannot say. A type that admits content the schema rejects is worse than no
    // type here, because it is the only contract a TypeScript author sees — so
    // the two halves and the union that joins them are pinned by name, in the
    // source text, for the same reason the enums above are.
    expect(schemaAt('$defs', 'widgetReference', 'dependentRequired')).toEqual({
      slots: ['aggregationPolicy', 'unattemptedChildPolicy'],
    });

    for (const required of [
      'slots: readonly ContainerSlot[];',
      'aggregationPolicy: AggregationPolicy;',
      'unattemptedChildPolicy: UnattemptedChildPolicy;',
    ]) {
      expect(envelopeSource, `the container half must require ${required}`).toContain(required);
    }

    for (const absent of [
      'slots?: undefined;',
      'aggregationPolicy?: undefined;',
      'unattemptedChildPolicy?: undefined;',
    ]) {
      // `?: undefined` AND NOT AN OMISSION. Written as three unmentioned members,
      // the two arms would be structurally compatible and a literal carrying
      // `slots` with no policies would match the leaf arm with `slots` treated as
      // excess — which is the literal the schema rejects.
      expect(envelopeSource, `the leaf half must state ${absent}`).toContain(absent);
    }

    expect(envelopeSource).toContain('export type WidgetReference = WidgetReferenceBase &');

    // And the two records the schema defines, with their required properties.
    const slot: ContainerSlot = { slotId: 'recall', childWidgetId: 'wg_7f3a9c', label: 'Recall' };
    const gate: GatingCondition = {
      slotId: 'apply',
      observedSlotId: 'recall',
      aspect: 'responded',
      equals: true,
    };
    expect(Object.keys(slot)).toEqual(
      schemaAt('$defs', 'containerSlot', 'required') as readonly string[],
    );
    expect(Object.keys(gate)).toEqual(
      schemaAt('$defs', 'gatingCondition', 'required') as readonly string[],
    );
  });
});

describe('ENVELOPE-036: an entry may carry theme tokens', () => {
  it('accepts an object of custom-property names to strings', () => {
    const envelope = validEnvelope();
    (envelope.widgets[0] as Record<string, unknown>).tokens = {
      '--wn-accent': '#aa0000',
      '--wn-space-sm': '12px',
    };
    expect(validate(envelope), JSON.stringify(validate.errors)).toBe(true);
  });

  it.each([
    ['a value that is not a string', { '--wn-accent': 8 }],
    ['a name without the leading dashes', { accent: '#aa0000' }],
    ['an array', ['#aa0000']],
    ['a value longer than 128 characters', { '--wn-accent': 'a'.repeat(129) }],
  ])('refuses %s', (_label, tokens) => {
    const envelope = validEnvelope();
    (envelope.widgets[0] as Record<string, unknown>).tokens = tokens;
    expect(validate(envelope)).toBe(false);
  });
});

describe('ENVELOPE-044: a slot time', () => {
  function timedEnvelope(at: unknown): unknown {
    const envelope = validEnvelope() as unknown as { widgets: Array<Record<string, unknown>> };
    const [first, second] = envelope.widgets;
    return {
      ...envelope,
      widgets: [
        {
          ...first,
          slots: [{ slotId: 'one', childWidgetId: second.widgetId, label: 'One', at }],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'exclude-from-denominator',
        },
        second,
      ],
    };
  }

  it('accepts zero and a fractional number of seconds', () => {
    expect(validate(timedEnvelope(0)), JSON.stringify(validate.errors)).toBe(true);
    expect(validate(timedEnvelope(250.5)), JSON.stringify(validate.errors)).toBe(true);
  });

  it('refuses a negative time', () => {
    expect(errorsFor(timedEnvelope(-1)).map((e) => e.keyword)).toContain('minimum');
  });

  it('refuses a time written as text', () => {
    expect(errorsFor(timedEnvelope('1:30')).map((e) => e.keyword)).toContain('type');
  });
});
