// Config-check control: its method answers in the wrong shape (LIFECYCLE-028).
import { ConfigCheckControl, problemsOf } from '../widget-base.js';

export const suggestedTagName = 'webnubs-check-malformed';
export const capabilities = Object.freeze([]);

export class WidgetClass extends ConfigCheckControl {
  static checkConfig(config) {
    return problemsOf(config).map((problem) => ({ where: problem.pointer, text: problem.message }));
  }
}
