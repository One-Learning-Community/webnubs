// The image hotspots widget's module: the exports a host resolves and the element a learner uses.
//
// An image with regions on it. A learner opens a region to read about it. There is no question
// and no score: the widget reports which share of the regions has been opened, and completion.
//
// Everything that is protocol (the host connection, the host-set properties, the notices, the
// root wrapper, saving and restoring, telemetry plumbing, `focus()`) is the base class's.
//
// THIS MODULE REGISTERS NOTHING: no `customElements.define`, no dynamic import, no live region.
// The editor's placement control is a separate module, `src/authoring/`, that learners never load.

import { html, unsafeCSS } from 'lit';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import { readOwn } from '@webnubs/widget-base/state';
import { uiStyleSheet } from '@webnubs/widget-base/ui';
import en from './messages/en.json' with { type: 'json' };
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/** The tag name this module suggests to a host (MODULE-011, MODULE-012). */
export const suggestedTagName = 'webnubs-image-hotspots';

/** The host services this widget calls (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** The regions as an array, without trusting the configuration to have one. */
function regionsOf(config) {
  const regions = readOwn(config, 'regions');
  return Array.isArray(regions) ? regions : [];
}

/** No regions at all: the empty notice. Any other wrong shape is the error notice. */
function hasNoRegions(config) {
  const regions = readOwn(config, 'regions');
  if (regions === undefined || regions === null) return true;
  return Array.isArray(regions) && regions.length === 0;
}

export class WidgetClass extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static catalog = en;
  static catalogPrefix = 'hotspots.';
  static unconfigured = 'blank';
  static empty = hasNoRegions;
  static emptyPointer = '/regions';
  static extraChecks = (config) =>
    Array.isArray(readOwn(config, 'regions')) ? [] : [{ pointer: '/regions', key: 'check.invalid' }];
  static styles = [uiStyleSheet(), styles, preferenceStyleSheet()];

  renderActivity() {
    return html`<div class="stage" part="stage" data-regions=${regionsOf(this.config).length}></div>`;
  }
}
