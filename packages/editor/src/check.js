// Check a whole asset before handing it back: every widget's own checks first, in document
// order, then the document's structure (ENVELOPE-042) and each container's agreement with its
// slots (ENVELOPE-048). The first refusal wins and names the widget and the field, so the editor
// can open that widget and focus that field. All of it runs in the browser; the host checks the
// same document again on save.
//
// Gates are not checked here. The editor writes only the "Require answers" chain or keeps a
// stored gate list untouched, and the host's save check runs ENVELOPE-043 on every save.

import { validateEnvelopeStructure } from '@webnubs/content-validate/envelope-structure';
import { validateSlotAgreement } from '@webnubs/content-validate/slot-agreement';
import { slotFieldsOf } from '@webnubs/form-schema/slot-fields';
import { localProblems } from './document.js';
import { typeKey } from './open/content.js';

export { typeKey };

/**
 * @typedef {{ok: true, content: object} | {ok: false, reason: string, widgetId?: string, pointer?: string,
 *   problems?: Array<{pointer: string, message: string}>, message?: string}} ContentVerdict
 */

/**
 * @param {{widgets: any[], metadata?: any}} content
 * @param {{
 *   bundles: Map<string, {formSchema: object} | {failed: string}>,
 *   validateConfig: (formSchema: object, config: unknown, metadata: unknown) => {valid: boolean, errors: ReadonlyArray<{instancePath: string, message: string}>},
 *   notUpgraded: Set<string>,
 *   widgetChecks?: Map<string, (config: unknown) => Array<{pointer: string, message: string}>>,
 *   messageFor?: (widgetId: string, pointer: string, value: unknown) => string | null,
 * }} deps
 *   `messageFor` is the field's own sentence for a value (the form's chrome), when the editor has one.
 * @returns {Promise<ContentVerdict>}
 */
export async function checkContent(content, deps) {
  const widgets = content.widgets;
  if (widgets.length === 0) return { ok: false, reason: 'empty', problems: [] };
  for (const [index, entry] of widgets.entries()) {
    const widgetId = entry.widgetId;
    const at = `/widgets/${index}`;
    const bundle = deps.bundles.get(typeKey(entry));
    if (bundle === undefined || 'failed' in bundle) {
      return { ok: false, reason: 'type-failed', widgetId, pointer: at, message: bundle?.failed ?? 'not loaded' };
    }
    if (deps.notUpgraded.has(widgetId)) return { ok: false, reason: 'not-upgraded', widgetId, pointer: at };

    const verdict = deps.validateConfig(bundle.formSchema, entry.config, content.metadata);
    if (!verdict.valid) {
      // One entry per field, deepest only, in the form's own words where it has them.
      const problems = localProblems(verdict, entry.config, (pointer, value) => deps.messageFor?.(widgetId, pointer, value) ?? null).map(
        (problem) => ({ pointer: `${at}/config${problem.pointer}`, message: problem.message }),
      );
      return { ok: false, reason: 'invalid-here', widgetId, pointer: problems[0]?.pointer ?? at, problems };
    }

    const own = deps.widgetChecks?.get(widgetId);
    const found = own ? own(entry.config) : [];
    if (found.length > 0) {
      const problems = found.map((p) => ({ pointer: `${at}/config${p.pointer}`, message: p.message }));
      return { ok: false, reason: 'widget', widgetId, pointer: problems[0].pointer, problems };
    }

    // CONTAINER-034: a module with a slot field is a container and its entry carries both
    // policies; the editor creates a container child without them, so the author is asked here.
    if (slotFieldsOf(bundle.formSchema).length > 0) {
      for (const key of ['aggregationPolicy', 'unattemptedChildPolicy']) {
        if (typeof entry[key] !== 'string') return { ok: false, reason: 'policies', widgetId, pointer: `${at}/${key}` };
      }
    }
  }

  const envelope = { schemaVersion: 1, contentInstanceId: 'editor', ...content };
  const structure = validateEnvelopeStructure(envelope);
  if (!structure.valid) return refusal('structure', structure.faults[0], widgets);

  const agreement = validateSlotAgreement(envelope, (entry) => {
    const bundle = deps.bundles.get(typeKey(entry));
    return bundle === undefined || 'failed' in bundle ? undefined : slotFieldsOf(bundle.formSchema);
  });
  if (!agreement.valid) return refusal('agreement', agreement.faults[0], widgets);

  return { ok: true, content };
}

/** A refusal from a document-wide fault, naming the widget its pointer starts in. */
function refusal(reason, fault, widgets) {
  const index = Number(fault.pointer.split('/')[2]);
  return {
    ok: false,
    reason,
    widgetId: widgets[index]?.widgetId,
    pointer: fault.pointer,
    problems: [{ pointer: fault.pointer, message: fault.message }],
  };
}

