// The page: a sidebar of examples, one example on stage at a time.
//
// ONE VIEWER AT A TIME, so the page has one live region, as a host must. Choosing an example
// tears the viewer down and boots a fresh one: `createViewer` takes its content once and has
// no setter, and a fresh store per boot means choosing an example again starts it over.

import { createViewer } from '@webnubs/viewer';

import { CATALOG, widgetOf, findExample } from './catalog.js';
import { buildExampleConfig } from './config.js';
import { INSTALL_RECORD_PATH } from './modules.js';
import { createSeededAdapter } from '@webnubs/demo-host/seeded-adapter';
import { parseSelection, selectionHref } from './selection.js';

const REPO = 'https://github.com/One-Learning-Community/webnubs/blob/main/';

const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const nav = $('gallery-nav');
const heading = $('stage-heading');
const purpose = $('panel-purpose');
const root = $('stage-viewer');
const contentPanel = $('panel-content');
const seedPanel = $('panel-seed');
const readme = /** @type {HTMLAnchorElement} */ ($('panel-readme').querySelector('a'));
const editPanel = $('panel-edit');
const edit = /** @type {HTMLAnchorElement} */ (editPanel.querySelector('a'));
const themeSelect = /** @type {HTMLSelectElement} */ ($('theme-select'));

const installRecord = fetch(new URL(INSTALL_RECORD_PATH, location.href)).then((response) => {
  if (!response.ok) throw new Error(`${INSTALL_RECORD_PATH}: HTTP ${response.status}`);
  return response.json();
});
// Handled where it is awaited; this keeps an early failure from logging as unhandled first.
installRecord.catch(() => {});

/** Put a message on the stage in place of the example, for a load that failed. */
function showLoadFailure() {
  const message = document.createElement('p');
  message.className = 'gallery-load-failure';
  message.setAttribute('role', 'alert');
  message.textContent = 'The gallery could not load its widgets. Reload the page to try again.';
  root.replaceChildren(message);
  fillPanel(contentPanel, undefined);
  fillPanel(seedPanel, undefined);
}

/** @type {{destroy(): void} | null} */
let viewer = null;
/** Bumped by every boot; a boot that finds it moved on was overtaken and stops. */
let generation = 0;

function renderNav() {
  const list = document.createElement('ul');
  for (const entry of CATALOG) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'gallery-nav__widget';
    name.textContent = entry.title;
    const examples = document.createElement('ul');
    for (const example of entry.examples) {
      const link = document.createElement('a');
      link.dataset.exampleId = example.id;
      link.textContent = example.label;
      const li = document.createElement('li');
      li.append(link);
      examples.append(li);
    }
    item.append(name, examples);
    list.append(item);
  }
  nav.replaceChildren(list);
}

/** @param {{exampleId: string, theme: string}} selection */
function reflect(selection) {
  document.documentElement.dataset.theme = selection.theme;
  themeSelect.value = selection.theme;
  for (const link of nav.querySelectorAll('a[data-example-id]')) {
    const a = /** @type {HTMLAnchorElement} */ (link);
    a.href = selectionHref(location.href, {
      exampleId: a.dataset.exampleId ?? '',
      theme: selection.theme,
    });
    if (a.dataset.exampleId === selection.exampleId) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

/**
 * @param {HTMLElement} panel
 * @param {unknown} value
 */
function fillPanel(panel, value) {
  panel.hidden = value === undefined;
  /** @type {HTMLElement} */ (panel.querySelector('code')).textContent =
    value === undefined ? '' : JSON.stringify(value, null, 2);
}

/**
 * @param {string} exampleId
 * @param {{focus: boolean}} options
 */
async function boot(exampleId, { focus }) {
  const mine = ++generation;
  onStage = exampleId;
  const example = /** @type {import('./catalog.js').Example} */ (findExample(exampleId));
  const entry = /** @type {import('./catalog.js').WidgetEntry} */ (widgetOf(exampleId));

  viewer?.destroy();
  viewer = null;
  root.replaceChildren();

  heading.textContent = `${entry.title}: ${example.label}`;
  purpose.textContent = entry.purpose;
  readme.href = `${REPO}${entry.readme}`;
  // The editor opens this example's content. Not the container: editing one means
  // assembling child widgets, which the editor does not do yet. Nor an entry marked
  // `editable: false`.
  editPanel.hidden = entry.module === 'container' || entry.editable === false;
  edit.setAttribute('href', `editor.html?widget=${entry.module}&from=${exampleId}`);
  document.title = `${entry.title}: ${example.label} · WebNubs widget gallery`;
  if (focus) heading.focus();

  let record;
  try {
    record = await installRecord;
  } catch (error) {
    if (mine !== generation) return;
    console.error('[gallery] the install record did not load.', error);
    showLoadFailure();
    return;
  }
  if (mine !== generation) return;

  const { origins, manifest, content, seeds } = buildExampleConfig({
    installRecord: record,
    href: location.href,
    example,
  });

  // A container's steps each have their own config; the panel shows the whole content then.
  fillPanel(contentPanel, content.widgets.length === 1 ? content.widgets[0].config : content);
  fillPanel(seedPanel, seeds.size === 0 ? undefined : Object.fromEntries(seeds));

  const adapter = createSeededAdapter(seeds, {
    onWrite: import.meta.env.DEV
      ? (widgetId, value) => console.debug('[gallery] writeState', widgetId, JSON.stringify(value))
      : undefined,
  });

  const created = createViewer({ origins, manifest, adapter, root, content });
  viewer = created;
  await created.boot();
}

function current() {
  return parseSelection(location.href);
}

nav.addEventListener('click', (event) => {
  const link = /** @type {HTMLElement} */ (event.target).closest('a[data-example-id]');
  if (link === null || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const selection = {
    exampleId: link.getAttribute('data-example-id') ?? '',
    theme: current().theme,
  };
  history.pushState(null, '', selectionHref(location.href, selection));
  reflect(selection);
  void boot(selection.exampleId, { focus: true });
});

/** The example on stage, so moving within it (the skip link, then Back) reboots nothing. */
let onStage = '';

window.addEventListener('popstate', () => {
  const selection = current();
  reflect(selection);
  if (selection.exampleId === onStage) return;
  void boot(selection.exampleId, { focus: true });
});

themeSelect.addEventListener('change', () => {
  const selection = { exampleId: current().exampleId, theme: themeSelect.value };
  history.replaceState(null, '', selectionHref(location.href, selection));
  reflect(selection);
});

renderNav();
const first = current();
// The example alone, for a page that frames it: the stylesheet hides the rest.
if (first.embed) document.documentElement.dataset.embed = '';
if (first.corrected) history.replaceState(null, '', selectionHref(location.href, first));
reflect(first);
await boot(first.exampleId, { focus: false });
