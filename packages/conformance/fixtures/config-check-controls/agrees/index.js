// Config-check control: conformant. Its method and its rendering agree; nothing interactive before a config.
import { ConfigCheckControl, problemsOf } from '../widget-base.js';

export const suggestedTagName = 'webnubs-check-agrees';
export const capabilities = Object.freeze([]);

export class WidgetClass extends ConfigCheckControl {
  static checkConfig(config) {
    return problemsOf(config);
  }
}
