// Config-check control: its method refuses `{}`, but it renders a button for `{}` anyway (LIFECYCLE-030).
import { ConfigCheckControl, problemsOf } from '../widget-base.js';

export const suggestedTagName = 'webnubs-check-disagrees';
export const capabilities = Object.freeze([]);

export class WidgetClass extends ConfigCheckControl {
  static showsControlWhenRefused = true;

  static checkConfig(config) {
    return problemsOf(config);
  }
}
