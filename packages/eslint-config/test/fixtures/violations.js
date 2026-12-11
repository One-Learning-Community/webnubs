// Fixture for ../ban-rules.test.js. EVERY LINE BELOW IS A DELIBERATE VIOLATION.
//
// Excluded from the repository's own lint run by an `ignores` entry in the root
// eslint.config.js — otherwise `pnpm lint` could never be green. The test lints it
// directly through the ESLint Node API, which does not consult that ignore list.
//
// Exactly one usage of each entry in BANNED_FORMS, in the same order. The test
// asserts set equality between the entries in the ban list and the entries actually
// reported here, so a ban added without a fixture case fails just as loudly as a
// rule that has silently stopped matching.

import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import katex from 'katex';
import { html, svg } from 'lit';

export function everyBannedForm(el, markup, tex, range, frame) {
  const a = unsafeHTML(markup); //                            unsafeHTML
  el.innerHTML = markup; //                                   innerHTML
  el.outerHTML = markup; //                                   outerHTML
  el.insertAdjacentHTML('beforeend', markup); //              insertAdjacentHTML
  el.setHTMLUnsafe(markup); //                                setHTMLUnsafe
  document.write(markup); //                                  document.write
  const f = new DOMParser().parseFromString(markup, 'text/html'); // parseFromString
  const g = range.createContextualFragment(markup); //        createContextualFragment
  frame.srcdoc = markup; //                                   srcdoc (property form)
  frame.setAttribute('srcdoc', markup); //                    srcdoc (setAttribute form)
  const p = Document.parseHTMLUnsafe(markup); //             parseHTMLUnsafe
  const b = eval(markup); //                                  eval
  const c = new Function('return 1'); //                      newFunction
  const d = katex.renderToString(tex); //                     katexRenderToString
  const e = katex.__renderToDomTree(tex).toMarkup(); //       toMarkup

  const h = html`<div .innerHTML=${markup}></div>`; //        litPropertyBinding
  const i = html`<iframe srcdoc=${markup}></iframe>`; //      litSrcdocBinding
  const j = svg`<g .innerHTML=${markup}></g>`; //            litPropertyBinding (svg tag)
  return [a, b, c, d, e, f, g, h, i, j, p];
}
