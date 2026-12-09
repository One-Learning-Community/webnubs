// Validate the editor artefacts and the widget's emitted shapes against the
// published schemas: form-schema.json against the 2020-12 meta-schema (FORM-005);
// a sample state record and the telemetry events against @webnubs/protocol-types.
import Ajv2020 from 'ajv/dist/2020.js';
import { readFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const ajv = new Ajv2020({ strict: false, allErrors: true });
let bad = 0;
const report = (name, ok, errors) => { if (!ok) bad += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(errors)); };

const form = read('../src/form-schema.json');
report('form-schema.json is valid 2020-12', ajv.validateSchema(form), ajv.errors);
const validateConfig = ajv.compile(form);
report('example config validates against form schema', validateConfig(read('../examples/fruit-or-vegetable.json')), validateConfig.errors);
const text = JSON.stringify(form);
report('no pattern/patternProperties/$dynamicRef (FORM-019, FORM-041)', !/"(pattern|patternProperties|\$dynamicRef|\$dynamicAnchor)"/.test(text));

const stateSchema = read('../node_modules/@webnubs/protocol-types/schemas/learner-state.schema.json');
const vs = ajv.compile(stateSchema);
const sample = { stateVersion: 1, payload: { placements: { apple: 'fruit' }, checked: false, attemptOpen: true } };
report('state record matches learner-state schema', vs(sample), vs.errors);

const telSchema = read('../node_modules/@webnubs/protocol-types/schemas/telemetry-event.schema.json');
const vt = ajv.compile(telSchema);
for (const event of [
  { verb: 'attempt.started', payload: {} },
  { verb: 'item.responded', payload: { itemId: 'apple', itemKind: 'matching', response: 'fruit', judgement: 'correct' } },
  { verb: 'result.scored', payload: { score: 5 / 6, complete: true } },
  { verb: 'result.scored', payload: { score: 0, complete: false } },
]) report(`telemetry ${event.verb}`, vt(event), vt.errors);
process.exit(bad ? 1 : 0);
