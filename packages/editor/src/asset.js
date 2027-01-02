// The whole asset an editor holds: `{widgets, metadata?}`, the content envelope's body. Pure
// operations, each returning a new document and leaving its argument untouched, so a Vue
// component can hold one document and replace it on every edit.
//
// THE ONE INVARIANT IT KEEPS: a container entry's `slots` follow its config (ENVELOPE-048).
// After any config change the editor calls `syncSlots`, which reorders the slots to the order
// the config places them in, drops slots the config placed before the change and no longer places
// together with every widget under them, and rewrites "Require answers to continue" gates for the new order. Custom gates
// are left exactly as they were.

import { slotIdsIn } from '@webnubs/form-schema/slot-fields';
import { gatesMode, requireAnswersGates } from './gates.js';
import { newSlotId, newWidgetId, takenIds } from './ids.js';

/**
 * @typedef {{widgets: any[], metadata?: any}} Content
 * @typedef {{pattern: string, accept?: string[], containers: boolean}} SlotField
 */

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** @param {Content} content @param {string} widgetId @param {(entry: any) => any} change */
function withEntry(content, widgetId, change) {
  return {
    ...content,
    widgets: content.widgets.map((entry) => (entry.widgetId === widgetId ? change(clone(entry)) : entry)),
  };
}

/** Set the value at an RFC 6901 pointer inside an object, creating nothing. */
function setAt(target, pointer, value) {
  const tokens = pointer
    .split('/')
    .slice(1)
    .map((t) => t.replaceAll('~1', '/').replaceAll('~0', '~'));
  let node = target;
  for (const token of tokens.slice(0, -1)) {
    if (node === null || typeof node !== 'object') return;
    node = node[token];
  }
  if (node !== null && typeof node === 'object' && tokens.length > 0) node[tokens.at(-1)] = value;
}

/** A new widget's entry. A container starts with no slots and no policies; its form asks for them. */
const newEntry = (widgetId, { module, defaults, isContainer }) => ({
  widgetId,
  module: clone(module),
  configVersion: defaults.configVersion,
  config: clone(defaults.config),
  ...(isContainer ? { slots: [] } : {}),
});

/**
 * Add a top-level widget: how an empty document gets its first one.
 *
 * @param {Content} content
 * @param {{module: object, packageName: string, defaults: {config: object, configVersion: number}, isContainer: boolean}} widget
 * @returns {{content: Content, widgetId: string}}
 */
export function addRoot(content, widget) {
  const widgetId = newWidgetId(widget.packageName, takenIds(content));
  return { content: { ...content, widgets: [...content.widgets, newEntry(widgetId, widget)] }, widgetId };
}

/**
 * Make a child widget in place: its entry, a slot on its parent naming it, and the slot id at
 * the parent's slot field. The child takes the type's display name as its label until the
 * author writes one (ENVELOPE-032 requires a label).
 *
 * @param {Content} content
 * @param {{parentId: string, pointer: string, module: object, packageName: string, name: string,
 *   defaults: {config: object, configVersion: number}, isContainer: boolean}} child
 * @returns {{content: Content, widgetId: string, slotId: string}}
 */
export function addChild(content, child) {
  const taken = takenIds(content);
  const widgetId = newWidgetId(child.packageName, taken);
  taken.add(widgetId);
  const slotId = newSlotId(taken);
  const entry = newEntry(widgetId, child);
  const withParent = withEntry(content, child.parentId, (parent) => {
    setAt(parent.config, child.pointer, slotId);
    parent.slots = [...(Array.isArray(parent.slots) ? parent.slots : []), { slotId, childWidgetId: widgetId, label: child.name }];
    return parent;
  });
  return { content: { ...withParent, widgets: [...withParent.widgets, entry] }, widgetId, slotId };
}

/**
 * Remove a widget and every widget under it. A ring of claims is walked once.
 *
 * @param {Content} content
 * @param {string} widgetId
 * @returns {Content}
 */
export function removeTree(content, widgetId) {
  const byId = new Map(content.widgets.map((entry) => [entry.widgetId, entry]));
  const gone = new Set();
  const visit = (id) => {
    if (gone.has(id) || !byId.has(id)) return;
    gone.add(id);
    for (const slot of Array.isArray(byId.get(id).slots) ? byId.get(id).slots : []) visit(slot?.childWidgetId);
  };
  visit(widgetId);
  return { ...content, widgets: content.widgets.filter((entry) => !gone.has(entry.widgetId)) };
}

/**
 * Remove one slot of a container and the widget tree it holds. A "Require answers" chain is
 * rewritten for the slots left; any other gates are kept as they are.
 *
 * @param {Content} content
 * @param {string} parentId
 * @param {string} slotId
 * @returns {Content}
 */
export function clearSlot(content, parentId, slotId) {
  const parent = content.widgets.find((entry) => entry.widgetId === parentId);
  const slot = parent?.slots?.find((s) => s.slotId === slotId);
  const before = (parent?.slots ?? []).map((s) => s.slotId);
  // Read before the slot goes: a chain over the old order is still the author's "Require answers".
  const mode = gatesMode(parent?.gates, before);
  const without = withEntry(content, parentId, (entry) => {
    entry.slots = (entry.slots ?? []).filter((s) => s.slotId !== slotId);
    if (mode === 'require-answers') entry.gates = requireAnswersGates(entry.slots.map((s) => s.slotId));
    return entry;
  });
  return slot ? removeTree(without, slot.childWidgetId) : without;
}

/**
 * Bring a container's slots in line with its config (ENVELOPE-048). Only a slot the previous
 * config placed and the new one does not is dropped, with its widget tree. A slot no config ever
 * placed (a container migrated from a revision that kept its children only in `slots`) is kept,
 * after the placed ones, so an edit never deletes children the author has not seen; the host's
 * check names it until it is placed.
 *
 * @param {Content} content
 * @param {string} parentId
 * @param {ReadonlyArray<SlotField>} slotFields
 * @param {object} [previousConfig] the config before this change; without it nothing is dropped
 * @returns {Content}
 */
export function syncSlots(content, parentId, slotFields, previousConfig) {
  const parent = content.widgets.find((entry) => entry.widgetId === parentId);
  if (!parent || slotFields.length === 0) return content;
  const existing = Array.isArray(parent.slots) ? parent.slots : [];
  const idsIn = (config) => [...new Set(slotIdsIn(config, slotFields).map((found) => found.slotId))];
  const placed = idsIn(parent.config);
  const wasPlaced = new Set(previousConfig === undefined ? [] : idsIn(previousConfig));
  const kept = [
    ...placed.map((id) => existing.find((slot) => slot.slotId === id)).filter(Boolean),
    ...existing.filter((slot) => !placed.includes(slot.slotId) && !wasPlaced.has(slot.slotId)),
  ];
  const dropped = existing.filter((slot) => !placed.includes(slot.slotId) && wasPlaced.has(slot.slotId));
  const before = existing.map((slot) => slot.slotId);
  const after = kept.map((slot) => slot.slotId);
  if (dropped.length === 0 && JSON.stringify(before) === JSON.stringify(after)) return content;

  const mode = gatesMode(parent.gates, before);
  let next = withEntry(content, parentId, (entry) => {
    entry.slots = clone(kept);
    if (mode === 'require-answers') entry.gates = requireAnswersGates(after);
    return entry;
  });
  for (const slot of dropped) next = removeTree(next, slot.childWidgetId);
  return next;
}

/**
 * The slots of a container that its config does not place: after a migration from a revision
 * that kept children only in `slots`, every one. The author places or removes each.
 *
 * @param {Content} content
 * @param {string} parentId
 * @param {ReadonlyArray<SlotField>} slotFields
 * @returns {any[]}
 */
export function unplacedSlots(content, parentId, slotFields) {
  const parent = content.widgets.find((entry) => entry.widgetId === parentId);
  if (!parent || slotFields.length === 0) return [];
  const placed = new Set(slotIdsIn(parent.config, slotFields).map((found) => found.slotId));
  return (Array.isArray(parent.slots) ? parent.slots : []).filter((slot) => !placed.has(slot.slotId));
}

/**
 * Place a slot the config does not place yet: in the first slot field that can take it, either
 * a single field that is empty (`/feature`) or a new last item of a repeat whose items hold the
 * slot field directly (`/steps/<each>/slot`; the item gets only that key here, and the caller
 * writes in its required defaults). The slots are then put in config order. Null when no field can take it, as for a
 * slot field nested two repeats deep.
 *
 * @param {Content} content
 * @param {string} parentId
 * @param {ReadonlyArray<SlotField>} slotFields
 * @param {string} slotId
 * @returns {Content | null}
 */
export function placeSlot(content, parentId, slotFields, slotId) {
  const parent = content.widgets.find((entry) => entry.widgetId === parentId);
  if (!parent) return null;
  const config = clone(parent.config ?? {});
  const unescape = (token) => token.replaceAll('~1', '/').replaceAll('~0', '~');
  const objectAt = (tokens) => {
    let node = config;
    for (const token of tokens) {
      if (node === null || typeof node !== 'object' || Array.isArray(node)) return null;
      if (!Object.hasOwn(node, token)) node[token] = {};
      node = node[token];
    }
    return node !== null && typeof node === 'object' && !Array.isArray(node) ? node : null;
  };
  for (const field of slotFields) {
    const tokens = field.pattern.split('/').slice(1).map(unescape);
    const stars = tokens.filter((token) => token === '*').length;
    if (stars === 0) {
      const holder = objectAt(tokens.slice(0, -1));
      const key = tokens.at(-1);
      if (holder !== null && (holder[key] === undefined || holder[key] === '')) {
        holder[key] = slotId;
        return syncSlots(setConfig(content, parentId, config, parent.configVersion), parentId, slotFields, parent.config);
      }
    } else if (stars === 1 && tokens.at(-2) === '*') {
      const holder = objectAt(tokens.slice(0, -3));
      const listKey = tokens.at(-3);
      if (holder !== null && listKey !== undefined && (holder[listKey] === undefined || Array.isArray(holder[listKey]))) {
        holder[listKey] = [...(holder[listKey] ?? []), { [tokens.at(-1)]: slotId }];
        return syncSlots(setConfig(content, parentId, config, parent.configVersion), parentId, slotFields, parent.config);
      }
    }
  }
  return null;
}

/** @param {Content} content @param {string} parentId @param {string} slotId @param {string} label */
export function setLabel(content, parentId, slotId, label) {
  return withEntry(content, parentId, (entry) => {
    entry.slots = (entry.slots ?? []).map((slot) => (slot.slotId === slotId ? { ...slot, label } : slot));
    return entry;
  });
}

/**
 * @param {Content} content
 * @param {string} widgetId
 * @param {{aggregationPolicy?: string, unattemptedChildPolicy?: string}} policies
 */
export function setPolicies(content, widgetId, policies) {
  return withEntry(content, widgetId, (entry) => ({ ...entry, ...policies }));
}

/**
 * Turn "Require answers to continue" on (the chain for the current slot order, kept as the
 * slots change) or off (no `gates` key at all).
 *
 * @param {Content} content
 * @param {string} widgetId
 * @param {boolean} on
 */
export function setRequireAnswers(content, widgetId, on) {
  return withEntry(content, widgetId, (entry) => {
    if (on) entry.gates = requireAnswersGates((entry.slots ?? []).map((slot) => slot.slotId));
    else delete entry.gates;
    return entry;
  });
}

/**
 * Replace one widget's settings. `tokens` undefined leaves its theme as it is; null removes it.
 *
 * @param {Content} content
 * @param {string} widgetId
 * @param {object} config
 * @param {number} configVersion
 * @param {object | null} [tokens]
 */
export function setConfig(content, widgetId, config, configVersion, tokens) {
  return withEntry(content, widgetId, (entry) => {
    entry.config = clone(config);
    entry.configVersion = configVersion;
    if (tokens === null) delete entry.tokens;
    else if (tokens !== undefined) entry.tokens = clone(tokens);
    return entry;
  });
}

/**
 * Record a picked asset's attribution in `metadata.assets`, replacing one with the same source.
 *
 * @param {Content} content
 * @param {{source: string}} asset
 */
export function setAsset(content, asset) {
  const assets = Array.isArray(content.metadata?.assets) ? content.metadata.assets : [];
  const at = assets.findIndex((entry) => entry?.source === asset.source);
  const next = at === -1 ? [...assets, clone(asset)] : assets.map((entry, i) => (i === at ? clone(asset) : entry));
  return { ...content, metadata: { ...(content.metadata ?? {}), assets: next } };
}

/**
 * The container holding a widget, and the slot it sits in; null for a top-level widget.
 *
 * @param {Content} content
 * @param {string} widgetId
 * @returns {{parentId: string, slotId: string} | null}
 */
export function parentOf(content, widgetId) {
  for (const entry of content.widgets) {
    const slot = (Array.isArray(entry.slots) ? entry.slots : []).find((s) => s?.childWidgetId === widgetId);
    if (slot) return { parentId: entry.widgetId, slotId: slot.slotId };
  }
  return null;
}

/**
 * The widgets from the top of the document down to `widgetId`, for the breadcrumb and depth.
 *
 * @param {Content} content
 * @param {string} widgetId
 * @returns {string[]}
 */
export function pathTo(content, widgetId) {
  const path = [widgetId];
  const seen = new Set(path);
  for (let up = parentOf(content, widgetId); up !== null && !seen.has(up.parentId); up = parentOf(content, up.parentId)) {
    path.unshift(up.parentId);
    seen.add(up.parentId);
  }
  return path;
}
