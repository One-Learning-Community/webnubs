// Config-check control: its method changes the document as it answers (LIFECYCLE-029).
import { ConfigCheckControl, problemsOf } from '../widget-base.js';

export const suggestedTagName = 'webnubs-check-touches-document';
export const capabilities = Object.freeze([]);

export class WidgetClass extends ConfigCheckControl {
  static checkConfig(config) {
    document.body.append(document.createElement('span'));
    return problemsOf(config);
  }
}
