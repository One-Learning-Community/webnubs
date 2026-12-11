// Config-check control: it shows a button before any configuration arrives (LIFECYCLE-010).
import { ConfigCheckControl, problemsOf } from '../widget-base.js';

export const suggestedTagName = 'webnubs-check-interactive-unconfigured';
export const capabilities = Object.freeze([]);

export class WidgetClass extends ConfigCheckControl {
  static showsControlUnconfigured = true;

  static checkConfig(config) {
    return problemsOf(config);
  }
}
