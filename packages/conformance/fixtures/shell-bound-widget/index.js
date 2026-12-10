// A second negative control for MODULE-030: a widget that always renders its shell, and
// fills it only when it can find itself through the document.
//
// This is the shape a Lit widget fails in. Lit always renders (its template markers are
// there even when the body is empty), so "did it render anything" cannot tell this widget
// apart from a working one. Inside a shadow root it does not own, the shell renders empty;
// in a light tree it renders its question. The suite must compare what rendered, not
// whether anything did.

export const suggestedTagName = 'vendor-shell-bound';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    const shell = document.createElement('div');
    shell.className = 'shell';
    root.replaceChildren(document.createComment('template marker'), shell);

    // THE DEFECT: the body is filled only when the document can see this element.
    if (document.querySelector(this.localName) !== this) return;
    const question = document.createElement('p');
    question.textContent = 'Which gas do plants take from the air?';
    shell.append(question);
  }
}
