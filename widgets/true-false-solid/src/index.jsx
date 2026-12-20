// webnubs-true-false-solid: true-false, built on Solid.
//
// THE SAME WIDGET AS `@webnubs/widget-true-false`, NOT A PORT OF IT. It takes that package's form
// schema, runtime catalog, stylesheet and saved-record format, and it renders the same markup
// (classes, parts, roles, ARIA), so one config renders in either build, a learner's saved work
// restores in either, and true-false's own behaviour tests run against this module unchanged
// (`vitest.config.ts` aliases `widget-under-test` here).
//
// What is here is the question, written as an ordinary Solid component. Everything that is
// protocol (the host connection, the host-set properties, the empty and error notices, the root
// wrapper with language, direction and preferences, saving and restoring, the call lifetime,
// telemetry plumbing and `focus()`) is `@webnubs/widget-base/solid`'s, over the same core the
// Lit base uses.
//
// Solid, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided (MODULE-001):
// imported by the specifiers a host maps, never bundled. Nothing is read from the environment
// (A11Y-012), and there is no live region (A11Y-005): announcements go through the host.
//
// EVENTS ARE `on:click`, NOT `onClick`. Solid delegates `onClick` to the document, and a click
// inside a shadow root reaches the document retargeted to the host element, so a delegated
// handler would never see which option was clicked.

import { createMemo, createSignal, onCleanup, onMount, createEffect, Show } from 'solid-js';
import { httpsOnly, inline } from '@webnubs/markdown-dom';
import {
  attemptLimit,
  attemptsRemain,
  recordScoredAttempt,
  scoreAttempt,
} from '@webnubs/widget-base/attempts';
import { attachSingleAnswerKeys } from '@webnubs/widget-base/keys-single';
import { defineSolidWidget } from '@webnubs/widget-base/solid';
import { readOwn } from '@webnubs/widget-base/state';
import en from '@webnubs/widget-true-false/catalog' with { type: 'json' };
import { trueFalseState } from '@webnubs/widget-true-false/state';
import {
  feedbackClass,
  feedbackIcon,
  markClass,
  optionClass,
} from '@webnubs/widget-true-false/look';
import { iconElement } from '@webnubs/widget-base/icons';
import { UI_CSS } from '@webnubs/widget-base/ui';
import STYLES from '@webnubs/widget-true-false/styles?inline';

/** The tag name this module suggests to a host (MODULE-011, MODULE-012). */
export const suggestedTagName = 'webnubs-true-false-solid';

/** The host services this widget calls (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** Every diagnostic starts with the widget's name, so an operator can grep it. */
const LOG_PREFIX = `[${suggestedTagName}]`;

/** The statement is the one item (TELEMETRY-008, TELEMETRY-022), and labels the radiogroup. */
const ITEM_ID = 'statement';
const STATEMENT_ID = 'statement';

/** The two options, in the order they render. Index 0 is True. */
const CHOICES = Object.freeze([true, false]);

/** Authored inline Markdown, https-only links (TEXT-009, TEXT-011). */
const markdown = (source) =>
  inline(typeof source === 'string' ? source : '', { urlPolicy: httpsOnly });

/** The question: a statement, True and False, Check, feedback, Try again. */
function TrueFalse(w) {
  const [attempt, setAttempt] = createSignal(1);
  const [response, setResponse] = createSignal(null);
  const [checked, setChecked] = createSignal(false);
  const [best, setBest] = createSignal(null);
  const [needsAnswer, setNeedsAnswer] = createSignal(false);

  const answer = () => readOwn(w.config(), 'answer') === 'true';
  const maxAttempts = () => attemptLimit(w.config());
  const remain = () => attemptsRemain(attempt(), maxAttempts());

  w.state({
    save: () => ({ attempt: attempt(), response: response(), checked: checked(), best: best() }),
    restore: (model) => {
      setAttempt(model.attempt);
      setResponse(model.response);
      setChecked(model.checked);
      setBest(model.best);
      if (model.response !== null || model.checked) w.resumeAttempt();
    },
  });

  const verdictText = (correct) =>
    w.text(
      correct ? 'verdict.correct' : answer() ? 'verdict.incorrect.true' : 'verdict.incorrect.false',
    );

  /** The learner chose an option. The first choice of an attempt starts it. */
  function choose(index) {
    if (checked()) return;
    const value = CHOICES[index];
    if (value === undefined) return;
    w.beginAttempt();
    setNeedsAnswer(false);
    if (response() === value) return;
    setResponse(value);
    w.save();
  }

  /** Check: judge, score, record, announce through feedback focus, save. */
  function check() {
    if (checked()) return;
    w.noteAction();
    if (response() === null) {
      setNeedsAnswer(true);
      w.announce(w.text('needsAnswer'));
      return;
    }
    w.beginAttempt();
    const correct = response() === answer();
    setBest(scoreAttempt([correct], best()).best);
    setChecked(true);
    setNeedsAnswer(false);
    recordScoredAttempt(
      w.services(),
      [
        {
          itemId: ITEM_ID,
          itemKind: 'choice',
          response: response(),
          judgement: correct ? 'correct' : 'incorrect',
        },
      ],
      { score: best(), complete: true, summary: verdictText(correct) },
      LOG_PREFIX,
    );
    w.focusAfterRender('.feedback');
    w.save();
  }

  /** Try again: a new attempt, with focus back on the options. */
  function retry() {
    if (!checked() || !remain()) return;
    w.noteAction();
    setAttempt(attempt() + 1);
    setResponse(null);
    setChecked(false);
    setNeedsAnswer(false);
    w.endAttempt();
    w.focusAfterRender('.option[tabindex="0"]');
    w.save();
  }

  // Authored text is parsed once per source string, so a re-render for any other reason (a
  // contrast change, a language change) keeps the same nodes, and focus on a link inside them.
  const statementSource = createMemo(() => readOwn(w.config(), 'statement'));
  const statement = createMemo(() => markdown(statementSource()));
  const authoredFeedback = createMemo(() => {
    const authored = readOwn(w.config(), response() ? 'trueFeedback' : 'falseFeedback');
    return typeof authored === 'string' && authored !== '' ? authored : null;
  });
  const feedback = createMemo(() => {
    const source = authoredFeedback();
    return source === null ? null : markdown(source);
  });

  // ── Keyboard ───────────────────────────────────────────────────────────────────────────

  let group;
  /** @type {() => HTMLElement[]} */
  const optionList = () => [...group.querySelectorAll('.option')];

  onMount(() => {
    const detach = attachSingleAnswerKeys(group, optionList, {
      onActivate: (option, index) => choose(index),
    });
    onCleanup(detach);
  });

  // The one tab stop sits on the chosen option, or on True, unless focus is in the group: the
  // keyboard module moves the stop with focus, and this must not take it back.
  createEffect(() => {
    const stop = response() === false ? 1 : 0;
    checked();
    if (group.matches(':focus-within')) return;
    optionList().forEach((option, index) => {
      option.tabIndex = index === stop ? 0 : -1;
    });
  });

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  /* The keyboard for the option row is owned by the single-answer module attached to the
     GROUP above: one tab stop, arrows between options, activation handed back through
     `choose`. true-false's `keyboard.test.js` asserts the traversal against real focus. */
  return (
    <>
      <p class="statement" part="statement" id={STATEMENT_ID}>
        {statement()}
      </p>
      <Show when={maxAttempts() !== null}>
        <p class="attempts">{w.text('attempt.counter', { n: attempt(), max: maxAttempts() })}</p>
      </Show>
      <div
        class="options"
        part="options"
        role="radiogroup"
        aria-labelledby={STATEMENT_ID}
        ref={(node) => {
          group = node;
        }}
      >
        {CHOICES.map((value, index) => (
          <div
            class={optionClass({
              chosen: response() === value,
              checked: checked(),
              correct: response() === answer(),
            })}
            part="option"
            role="radio"
            aria-checked={response() === value ? 'true' : 'false'}
            aria-disabled={checked() ? 'true' : 'false'}
            on:click={() => choose(index)}
          >
            <span class={markClass(response() === value)} aria-hidden="true"></span>
            <span class="option-label">{w.text(value ? 'option.true' : 'option.false')}</span>
          </div>
        ))}
      </div>
      <Show
        when={checked()}
        fallback={
          <>
            <button
              type="button"
              class="action wn-btn wn-btn--primary check"
              part="check"
              on:click={check}
            >
              {w.text('action.check')}
            </button>
            <Show when={needsAnswer()}>
              <p class="needs-answer">{w.text('needsAnswer')}</p>
            </Show>
          </>
        }
      >
        <div class={feedbackClass(response() === answer())} part="feedback" tabindex="-1">
          {iconElement(feedbackIcon(response() === answer()))}
          <div class="feedback-text">
            <p class="verdict wn-feedback__title" part="verdict">
              {verdictText(response() === answer())}
            </p>
            <Show when={feedback()}>
              <p class="choice-feedback wn-feedback__body">{feedback()}</p>
            </Show>
          </div>
        </div>
        <Show when={remain()}>
          <button
            type="button"
            class="action wn-btn wn-btn--secondary retry"
            part="retry"
            on:click={retry}
          >
            {iconElement('retry')} {w.text('action.retry')}
          </button>
        </Show>
      </Show>
    </>
  );
}

const WebnubsTrueFalseSolid = defineSolidWidget(
  {
    name: suggestedTagName,
    // The runtime catalog is true-false's, keys and all.
    catalogPrefix: 'webnubs-true-false.',
    capabilities,
    catalog: en,
    // The one thing this widget insists on itself: a statement, because the activity is the
    // statement. Everything else about the settings (the answer, the feedback, the attempt limit)
    // was checked by the host when it accepted the content (FORM-055). true-false states the
    // same rule, and the shared browser tests hold both builds to it.
    extraChecks: (config) => {
      const statement = readOwn(config, 'statement');
      return typeof statement === 'string' && statement.trim() !== ''
        ? []
        : [{ pointer: '/statement', key: 'check.invalid' }];
    },
    state: trueFalseState,
    focusTarget: (root) =>
      root.querySelector('.option[tabindex="0"]') ?? root.querySelector('.action'),
  },
  TrueFalse,
  { styles: [UI_CSS, STYLES] },
);

export { WebnubsTrueFalseSolid as WidgetClass };
