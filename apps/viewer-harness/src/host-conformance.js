// The page the host conformance tier grades this application through.
//
// -- WHY THIS EXISTS, AND WHY IT IS NOT index.html --
//
// `packages/conformance` can grade a HOST as of Phase 05.5, and the tier had until now only
// ever been pointed at fixture hosts the suite itself wrote. That proves the assertions can
// pass and fail; it proves nothing about whether the REFERENCE VIEWER is conformant. This
// page is what makes that question askable — and it has to be a separate document, because
// the deck on `index.html` is a demonstration of content and the probe is not content.
//
// -- IT GOES THROUGH THE REAL INSTALL PATH, WHICH IS THE ENTIRE POINT --
//
// The probe is installed by `scripts/prepare-artifacts.mjs`, digested into
// `install-record.json`, named by a content envelope, and mounted by `createViewer` — so it
// is verified against the manifest, evaluated from a blob URL, and handed a host-services
// grant exactly as any widget is. A page that shortcut any of that would grade an
// arrangement this application does not otherwise have, and a green run would mean nothing.
//
// -- ONE WIDGET, AND A CONTENT INSTANCE THAT COMES FROM THE QUERY STRING --
//
// The tier asks for four cases. Three of them need one mount; the `state-keying` pair needs
// the SAME widget identifier under TWO DIFFERENT content instances, which is how a host that
// keys learner state by the widget alone is caught. The instance is therefore a parameter
// here rather than the module-level constant the deck uses.

import { createViewer } from '@webnubs/viewer';
import { createScorm12Adapter } from '@webnubs/telemetry-scorm12';

import { INSTALL_RECORD_PATH, WIDGET_MODULES, originsFrom } from './config.js';

/**
 * The tag name the probe suggests. Fixed by the conformance package. The viewer registers each
 * module under a name derived from it plus a suffix from the pinned URL (`grout-host-probe-…`),
 * so the element is found by that prefix, never by this name exactly.
 */
const PROBE_TAG = 'grout-host-probe';

/**
 * The widget identifier the probe mounts under, and it is DELIBERATELY THE SAME FOR EVERY
 * CASE.
 *
 * ENVELOPE-011 keys learner state by the tuple of content instance and widget identifier;
 * ENVELOPE-012 forbids keying by the widget identifier alone. The tier separates the two by
 * mounting one widget identifier under two content instances and checking what the second
 * one can see. A page that varied this per case would make both hosts look identical and
 * the tier would report a pass it had not earned.
 */
const WIDGET_ID = 'grout-host-probe-widget';

const params = new URLSearchParams(location.search);
const caseName = params.get('case') ?? 'channel';

const root = document.getElementById('root');

/**
 * Build the viewer's three arguments for a single probe mount.
 *
 * Written here rather than through `buildViewerConfig` because that function builds the
 * DECK — its content comes from `activitiesFor`, and its content instance is the deck's
 * constant. Bending it to also produce this would put a branch inside the thing that
 * describes the demonstration, for the benefit of a page the demonstration does not use.
 *
 * @param {{modules: Array<{path: string, integrity: string, title?: string}>}} installRecord
 * @returns {{origins: Record<string, string>, manifest: Record<string, object>, content: object}}
 */
function probeConfig(installRecord) {
  const configured = WIDGET_MODULES.find((module) => module.name === 'host-probe');
  const installed = installRecord.modules.find((entry) => entry.path === configured.path);
  if (installed === undefined) {
    throw new Error(
      `the install record carries no module at "${configured.path}". ` +
        '`scripts/prepare-artifacts.mjs` installs one module per entry in WIDGET_MODULES, ' +
        'so a record short of the probe was written by a run that predates it.',
    );
  }

  const manifest = {};
  for (const entry of installRecord.modules) manifest[entry.integrity] = { title: entry.title };

  return {
    origins: originsFrom(location.href),
    manifest,
    content: {
      schemaVersion: 1,
      // The case name IS the content instance, which is what gives the two `state-keying`
      // cases two instances without this page knowing anything about why.
      contentInstanceId: `grout-host-conformance-${caseName}`,
      widgets: [
        {
          widgetId: WIDGET_ID,
          module: {
            origin: 'primary',
            path: `./${installed.path}`,
            integrity: installed.integrity,
          },
          // THE CASE TRAVELS IN THE CONFIG, WHICH IS THE CONTRACT'S OWN MECHANISM.
          // LIFECYCLE-008 obliges a host to deliver configuration by setting a PROPERTY on
          // the element, and the viewer does exactly that at mount. An attribute would not
          // work here at all: the viewer owns instantiation, so the element connects before
          // this page could set one.
          config: { case: caseName },
          configVersion: 1,
        },
      ],
    },
  };
}

const installRecord = await (await fetch(new URL(INSTALL_RECORD_PATH, location.href))).json();
const { origins, manifest, content } = probeConfig(installRecord);

const adapter = createScorm12Adapter({
  contentInstanceId: content.contentInstanceId,
});

const viewer = createViewer({ origins, manifest, adapter, root, content });
const stats = await viewer.boot();

// The status line is this page talking about itself. A tier reading a page that mounted
// nothing gets a cantTell and no explanation; a person opening it gets this. The viewer
// mounts inside its own shadow root, on the `[data-webnubs-viewer]` element it appends to
// `root`, so the probe is looked for there (and in `root` itself, for a light mount).
const viewerRoot = root.querySelector(':scope > [data-webnubs-viewer]')?.shadowRoot ?? root;
const probe = [...viewerRoot.querySelectorAll('*')].find((element) =>
  element.localName.startsWith(`${PROBE_TAG}-`),
);
document.getElementById('state').textContent =
  `case: ${caseName} \u00b7 instance: ${content.contentInstanceId} \u00b7 ` +
  `mounted: ${stats.mounted} of ${stats.widgets} \u00b7 probe element: ${probe ? 'found' : 'ABSENT'}`;
