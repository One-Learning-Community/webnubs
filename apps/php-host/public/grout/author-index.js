// The author's content list: "New content" and "Copy". Hand-written, no build, no imports.
//
// Progressive enhancement over server-rendered forms, and it decides nothing: each form is one
// JSON request whose verdict is the server's (ContentComposer::create). On success the page goes
// to the new content's author page. A refusal (a 200 `{ok:false}` verdict, or any transport
// fault) fills a VISIBLE summary and moves focus to it: no failure path here is silent.
//
// SAFETY. Every node is built with createElement and textContent. No markup is ever parsed from
// a string.

const data = JSON.parse(document.getElementById('grout-compose-data')?.textContent ?? '{}');

/** Transport faults, by status: what happened, in a sentence a person can act on. */
const TRANSPORT = {
  404: 'The server could not find what this names (authoring may have been switched off). Nothing was created. Reload the page.',
  413: 'The request was larger than the server accepts. Nothing was created.',
  419: 'Your session or its security token expired. Nothing was created. Reload the page and try again.',
  422: 'The server did not recognise this request. Nothing was created. Reload the page and try again.',
  429: 'Too many requests in a short time. Nothing was created. Wait a moment and try again.',
  503: "The server's check could not run, so nothing was created. Try again; if it persists, the host's node setup needs attention.",
};

let inFlight = false;

function field(form, name) {
  const control = form.elements.namedItem(name);
  return control && 'value' in control ? control.value : '';
}

/** A Copy form carries the source in a hidden `copyOf`; a New form the root widget's `module`. */
function body(form) {
  return form.elements.namedItem('copyOf')
    ? { title: field(form, 'title'), copyOf: field(form, 'copyOf') }
    : { title: field(form, 'title'), module: field(form, 'module') };
}

/** Show a refusal: its message and every problem, then move focus to it. */
function refuse(message, problems = []) {
  const summary = document.getElementById('compose-refusal');
  if (summary === null) return;
  document.getElementById('compose-refusal-message').textContent = message;
  const list = document.getElementById('compose-refusal-problems');
  list.replaceChildren();
  for (const problem of problems) {
    const item = document.createElement('li');
    const where = [problem.widgetId, problem.pointer].filter((p) => typeof p === 'string' && p !== '');
    item.textContent = `${where.length ? `${where.join(' ')}: ` : ''}${problem.rule}. ${problem.message}`;
    list.append(item);
  }
  summary.hidden = false;
  summary.focus();
}

async function create(form) {
  if (inFlight || typeof data.urls?.create !== 'string') return;
  inFlight = true;
  try {
    let response;
    try {
      response = await fetch(data.urls.create, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': data.csrfToken ?? '' },
        body: JSON.stringify(body(form)),
      });
    } catch {
      refuse('The server could not be reached. Nothing was created. Check the connection and try again.');
      return;
    }
    let answer = null;
    try {
      answer = await response.json();
    } catch {
      answer = null;
    }
    if (response.status === 200 && answer?.ok === true && typeof answer.url === 'string') {
      location.assign(answer.url);
      return;
    }
    if (response.status === 200 && answer?.ok === false && typeof answer.rule === 'string') {
      refuse(`${answer.rule}: ${answer.message}`, Array.isArray(answer.problems) ? answer.problems : []);
      return;
    }
    refuse(TRANSPORT[response.status] ?? `The server answered HTTP ${response.status}. Nothing was created.`);
  } finally {
    inFlight = false;
  }
}

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || form.dataset.op !== 'create') return;
  event.preventDefault();
  create(form);
});
