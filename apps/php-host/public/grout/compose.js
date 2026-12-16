// The composition pages' one script (quick task 260928-g4h). Hand-written, no build. Its one
// import is the runtime viewer, dynamic, on Publish only, resolved by the page's import map.
//
// It is progressive enhancement over server-rendered markup, and it decides nothing: every
// operation is a JSON request whose verdict is the server's (ContentComposer). What it owns is
// what a person perceives:
//
//  - after an operation, focus lands where the work is: the moved, added, duplicated or renamed
//    widget's heading; the Widgets heading after a removal; the Publish heading after publish
//    or discard; the new page's heading after create (L4). The page reloads to show the
//    server's truth, so the target travels in sessionStorage, keyed by path;
//  - a refusal (a 200 `{ok:false}` verdict, or any transport fault) fills a VISIBLE summary and
//    moves focus to it. A gate that tells nobody is a bug (the F-50 lesson), so no failure
//    path here is silent.
//
// SAFETY. Every node is built with createElement and textContent. No markup is ever parsed from
// a string, and no CSS selector is ever built from an author value: a widget is found by
// comparing `dataset.widgetId` across `[data-widget-id]` elements, and a heading is one of a
// closed set of fixed ids.

const data = JSON.parse(document.getElementById('grout-compose-data')?.textContent ?? '{}');
const FOCUS_KEY = 'grout.compose.focus';
const HEADINGS = new Set(['compose-heading', 'widgets-heading', 'publish-heading', 'container-heading']);

/** Transport faults, by status: what happened, in a sentence a person can act on. */
const TRANSPORT = {
  404: 'The server could not find what this operation names (it may have been removed, or authoring was switched off). Nothing was saved. Reload the page.',
  413: 'The request was larger than the server accepts. Nothing was saved.',
  419: 'Your session or its security token expired. Nothing was saved. Reload the page and try again.',
  422: 'The server did not recognise this request. Nothing was saved. Reload the page and try again.',
  429: 'Too many requests in a short time. Nothing was saved. Wait a moment and try again.',
  503: "The server's check could not run, so nothing was saved. Try again; if it persists, the host's node setup needs attention.",
};

/**
 * Each operation: its URL key in the data block, how it builds its body from the control that
 * started it, where focus goes on success, and the summary's heading if it is refused.
 */
const OPERATIONS = {
  create: {
    // A Copy form carries the source in a hidden `copyOf` field (R15).
    body: (form) => (form.elements.namedItem('copyOf') ? { title: field(form, 'title'), copyOf: field(form, 'copyOf') } : { title: field(form, 'title') }),
    done: (answer) => ({ path: new URL(answer.url, location.href).pathname, heading: 'compose-heading', navigate: answer.url }),
  },
  add: {
    // The "Add a container" form carries the two policies; the server refuses one left unchosen.
    body: (form) =>
      form.dataset.container === undefined
        ? { module: field(form, 'module'), name: field(form, 'name') }
        : {
            module: field(form, 'module'),
            name: field(form, 'name'),
            container: { aggregationPolicy: field(form, 'aggregationPolicy'), unattemptedChildPolicy: field(form, 'unattemptedChildPolicy') },
          },
    done: (answer) => ({ widgetId: answer.focus }),
  },
  container: {
    method: 'PUT',
    body: (form) => ({
      widgetId: data.container?.widgetId ?? '',
      slots: rows(form, '#slot-rows > [data-slot-row]').map((row) => {
        // A new row has no slotId; the server mints one from its label.
        const slotId = row.querySelector('input[name="slotId"]');
        // A timed container's time (MODULE-040): m:ss or h:mm:ss becomes seconds. A blank time
        // is left out and anything unreadable is sent as typed, so the server refuses either
        // with its own message rather than this page guessing.
        const at = row.querySelector('input[name="at"]');
        const typed = at?.value.trim() ?? '';
        return {
          ...(slotId ? { slotId: slotId.value } : {}),
          childWidgetId: row.querySelector('select[name="childWidgetId"]')?.value ?? '',
          label: row.querySelector('input[name="label"]')?.value ?? '',
          ...(at && typed !== '' ? { at: seconds(typed) ?? typed } : {}),
        };
      }),
      aggregationPolicy: field(form, 'aggregationPolicy'),
      unattemptedChildPolicy: field(form, 'unattemptedChildPolicy'),
      gates: rows(form, '#gate-rows > [data-gate-row]').map((row) => ({
        slotId: row.querySelector('select[name="slotId"]')?.value ?? '',
        observedSlotId: row.querySelector('select[name="observedSlotId"]')?.value ?? '',
        aspect: row.querySelector('select[name="aspect"]')?.value ?? '',
        equals: row.querySelector('select[name="equals"]')?.value === 'true',
      })),
      // Sent only when the checkbox is there and usable: custom gates disable it, and then the
      // gates above are saved as they are.
      ...requireAnswers(form),
    }),
    done: () => ({ heading: 'container-heading' }),
  },
  publish: {
    body: () => ({}),
    done: () => ({ heading: 'publish-heading' }),
    refusedHeading: 'Not published',
  },
  discard: {
    body: () => ({}),
    done: () => ({ heading: 'publish-heading' }),
  },
  move: {
    body: (button) => ({ widgetId: widgetOf(button), direction: button.dataset.direction ?? '' }),
    done: (answer) => ({ widgetId: answer.focus }),
  },
  duplicate: {
    body: (button) => ({ widgetId: widgetOf(button) }),
    done: (answer) => ({ widgetId: answer.focus }),
  },
  rename: {
    body: (form) => ({ widgetId: widgetOf(form), newWidgetId: field(form, 'newWidgetId') }),
    done: (answer) => ({ widgetId: answer.focus }),
  },
  remove: {
    body: (button) => ({ widgetId: widgetOf(button) }),
    done: () => ({ heading: 'widgets-heading' }),
  },
};

let inFlight = false;

function field(form, name) {
  const control = form.elements.namedItem(name);
  return control && 'value' in control ? control.value : '';
}

/** "1:30", "1:30.25" or "1:02:05" as seconds; null for anything else, including "1:75". */
function seconds(text) {
  const match = /^(?:(\d+):)?(\d+):([0-5]\d(?:\.\d{1,3})?)$/.exec(text);
  if (match === null) return null;
  const [, h, m, s] = match;
  if (h !== undefined && Number(m) > 59) return null;
  return Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s);
}

/**
 * The last custom gate row is gone, so "Require answers to continue" is usable again before the
 * save, not only after it: enable the checkbox and drop the note that said why it was not.
 */
function customGatesGone(form) {
  const box = form?.elements.namedItem('requireAnswers');
  if (!(box instanceof HTMLInputElement) || !box.disabled) return;
  box.disabled = false;
  form.querySelector('[data-custom-gates]')?.remove();
}

function requireAnswers(form) {
  const box = form.elements.namedItem('requireAnswers');
  return box instanceof HTMLInputElement && !box.disabled ? { requireAnswers: box.checked } : {};
}

function rows(form, selector) {
  return [...form.querySelectorAll(selector)];
}

/**
 * The container editor's row controls, all local until Save: add a row from its <template>
 * (focus its first control), move a row within its list (focus its label, or first control),
 * remove one (focus the list's Add button). Nothing here is sent until the form is submitted.
 */
function rowControl(button) {
  const action = button.dataset.row;
  if (action === 'add') {
    const template = document.getElementById(button.dataset.template ?? '');
    const list = document.getElementById(button.dataset.rows ?? '');
    if (!(template instanceof HTMLTemplateElement) || list === null) return;
    const row = template.content.firstElementChild?.cloneNode(true);
    if (!(row instanceof HTMLElement)) return;
    list.append(row);
    row.querySelector('select, input:not([type="hidden"])')?.focus();
    return;
  }

  const row = button.closest('li');
  const list = row?.parentElement;
  if (!row || !list) return;
  const focusIn = (target) => (target.querySelector('input[name="label"]') ?? target.querySelector('select'))?.focus();

  if (action === 'up' && row.previousElementSibling) {
    list.insertBefore(row, row.previousElementSibling);
    focusIn(row);
  } else if (action === 'down' && row.nextElementSibling) {
    list.insertBefore(row.nextElementSibling, row);
    focusIn(row);
  } else if (action === 'remove') {
    const add = list.closest('fieldset')?.querySelector('button[data-row="add"]');
    row.remove();
    add?.focus();
    if (list.id === 'gate-rows' && list.children.length === 0) customGatesGone(list.closest('form'));
  }
}

/** The widget a control belongs to: the widgetId of its enclosing list item, read from the DOM. */
function widgetOf(control) {
  return control.closest('[data-widget-id]')?.dataset.widgetId ?? '';
}

function remember(record) {
  try {
    sessionStorage.setItem(FOCUS_KEY, JSON.stringify(record));
  } catch {
    // Storage refused: the page still reloads to the server's truth, without the focus move.
  }
}

/** Consume a stored focus record meant for this page, and focus its target. */
function restoreFocus() {
  let record;
  try {
    record = JSON.parse(sessionStorage.getItem(FOCUS_KEY) ?? 'null');
    sessionStorage.removeItem(FOCUS_KEY);
  } catch {
    record = null;
  }
  if (record === null || typeof record !== 'object' || record.path !== location.pathname) return;

  let target = null;
  if (typeof record.widgetId === 'string') {
    for (const item of document.querySelectorAll('[data-widget-id]')) {
      if (item.dataset.widgetId === record.widgetId) {
        target = item.querySelector('[data-focus-target]');
        break;
      }
    }
  }
  if (target === null && typeof record.heading === 'string' && HEADINGS.has(record.heading)) {
    target = document.getElementById(record.heading);
  }
  target?.focus();
}

/** Show a refusal: heading, the rule and message, and every problem, then move focus to it. */
function refuse(heading, message, problems = []) {
  const summary = document.getElementById('compose-refusal');
  if (summary === null) return;
  document.getElementById('compose-refusal-heading').textContent = heading;
  document.getElementById('compose-refusal-message').textContent = message;

  const list = document.getElementById('compose-refusal-problems');
  list.replaceChildren();
  for (const problem of problems) {
    const item = document.createElement('li');
    const parts = [];
    if (typeof problem.widgetId === 'string') parts.push(problem.widgetId);
    if (typeof problem.pointer === 'string' && problem.pointer !== '') parts.push(problem.pointer);
    item.textContent = `${parts.length ? `${parts.join(' ')}: ` : ''}${problem.rule}. ${problem.message}`;
    if (typeof problem.editUrl === 'string') {
      const link = document.createElement('a');
      link.href = problem.editUrl;
      link.textContent = `Edit ${problem.widgetId ?? 'this widget'}`;
      item.append(' ', link);
    }
    list.append(item);
  }

  summary.hidden = false;
  summary.focus();
}

/**
 * Send one operation's JSON. Answers `{status, answer}`, or `{unreachable: true}` when the
 * request never reached the server.
 */
async function send(url, method, body) {
  let response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': data.csrfToken ?? '',
      },
      body: JSON.stringify(body),
    });
  } catch {
    return { unreachable: true };
  }
  let answer = null;
  try {
    answer = await response.json();
  } catch {
    answer = null;
  }
  return { status: response.status, answer };
}

/** Show a refused or failed answer. Answers whether there was one to show. */
function refusedBy(sent, heading) {
  if (sent.unreachable) {
    refuse(heading, 'The server could not be reached. Nothing was saved. Check the connection and try again.');
    return true;
  }
  if (sent.status === 200 && sent.answer?.ok === true) return false;
  if (sent.status === 200 && sent.answer?.ok === false && typeof sent.answer.rule === 'string') {
    refuse(heading, `${sent.answer.rule}: ${sent.answer.message}`, Array.isArray(sent.answer.problems) ? sent.answer.problems : []);
    return true;
  }
  refuse(heading, TRANSPORT[sent.status] ?? `The server answered HTTP ${sent.status}. Nothing was saved.`);
  return true;
}

/**
 * Ask every widget on the page about its own config before publishing (LIFECYCLE-031), through
 * the runtime viewer: the same module resolution, install gate and verified registration the
 * learner's page uses. Answers the problems, each shaped like a server problem, with the
 * widget's edit link when it has one. A widget that cannot be loaded is a problem too: publishing
 * unchecked is the silent pass the check exists to prevent.
 */
async function widgetProblems(check) {
  const { checkConfigWith, loadWidgetClasses } = await import('@webnubs/viewer');
  const loaded = await loadWidgetClasses(check);
  const problems = [];
  // Entries the host could not resolve to a module the viewer can load: never asked, so refused.
  for (const entry of Array.isArray(check.unresolved) ? check.unresolved : []) {
    problems.push({
      rule: 'widget-check',
      widgetId: entry.widgetId,
      pointer: '',
      message: `The widget could not be loaded to check its settings (${entry.message}).`,
    });
  }
  for (const entry of check.content.widgets) {
    const found = loaded.get(entry.widgetId);
    const answer = found?.ok
      ? checkConfigWith(found.WidgetClass, entry.config, { locale: data.locale })
      : [{ pointer: '', message: `The widget could not be loaded to check its settings (${found?.message ?? 'not found'}).` }];
    for (const problem of answer) {
      problems.push({
        rule: 'widget-check',
        widgetId: entry.widgetId,
        pointer: problem.pointer,
        message: problem.message,
        ...(typeof check.editUrls?.[entry.widgetId] === 'string' ? { editUrl: check.editUrls[entry.widgetId] } : {}),
      });
    }
  }
  return problems;
}

async function perform(name, control) {
  const operation = OPERATIONS[name];
  const url = data.urls?.[name];
  if (operation === undefined || typeof url !== 'string' || inFlight) return;
  inFlight = true;

  const refusedHeading = operation.refusedHeading ?? 'Not saved';
  try {
    // PUBLISH ASKS FIRST, IN THE AUTHOR PAGE'S ORDER: the server's own checks without writing
    // (`dryRun`), which also answer the CURRENT draft's check data and revision; then each
    // widget's own check on exactly that draft (LIFECYCLE-031); then the publish, bound to that
    // revision, so a draft that changed in between is refused rather than published unchecked.
    let body = operation.body(control);
    if (name === 'publish') {
      const dry = await send(url, 'POST', { dryRun: true });
      if (refusedBy(dry, refusedHeading)) return;
      let problems;
      try {
        problems = await widgetProblems(dry.answer.check);
      } catch (error) {
        problems = [{ rule: 'widget-check', pointer: '', message: `The widgets could not be checked (${error instanceof Error ? error.message : String(error)}).` }];
      }
      if (problems.length > 0) {
        refuse(refusedHeading, "widget-check: Some widgets can't use their settings, so nothing was published. Fix each one in its editor, then publish.", problems);
        return;
      }
      // No revision means no draft when the widgets were asked. `{}` would publish whatever
      // draft exists when it arrives, which nobody checked, so nothing is sent.
      if (typeof dry.answer.revision !== 'string') {
        refuse(refusedHeading, 'There was no draft to publish when the widgets were checked, so nothing was published. Reload the page and try again.');
        return;
      }
      body = { revision: dry.answer.revision };
    }

    const sent = await send(url, operation.method ?? 'POST', body);
    if (refusedBy(sent, refusedHeading)) return;

    const record = operation.done(sent.answer, control);
    remember({ path: record.path ?? location.pathname, widgetId: record.widgetId, heading: record.heading });
    if (typeof record.navigate === 'string') location.assign(record.navigate);
    else location.reload();
  } finally {
    inFlight = false;
  }
}

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || form.dataset.op === undefined) return;
  event.preventDefault();
  perform(form.dataset.op, form);
});

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const row = target?.closest('button[data-row]');
  if (row) {
    rowControl(row);
    return;
  }
  const button = target?.closest('button[data-op]');
  if (!button || button.type === 'submit') return;
  perform(button.dataset.op, button);
});

restoreFocus();
