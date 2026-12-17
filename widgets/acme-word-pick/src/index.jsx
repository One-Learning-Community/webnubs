// acme-word-pick: Pick the words. The learner picks every word in a passage that fits a prompt
// ("Pick the verbs"), then checks. SPIKE: the view is `WordPick.rozie`, compiled by Rozie's
// Solid target; this file is the Grout side (state, saving, telemetry) and stays plain Solid.
import { createMemo, createSignal } from 'solid-js';
import { validate } from '@webnubs/content-validate';
import { httpsOnly, inline } from '@webnubs/markdown-dom';
import { defineSolidWidget } from '@webnubs/widget-base/solid';
import { readOwn } from '@webnubs/widget-base/state';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import { markWords, parsePassage } from './passage.js';
import { state } from './state.js';
import STYLES from './styles.css?inline';
import WordPick from './WordPick.rozie';

/** The tag name this module suggests to a host, and the services it calls. */
export const suggestedTagName = 'acme-word-pick';
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

function Activity(w) {
  const [picked, setPicked] = createSignal(/** @type {number[]} */ ([]));
  const [checked, setChecked] = createSignal(false);
  const promptSource = createMemo(() => readOwn(w.config(), 'prompt'));
  const prompt = createMemo(() => inline(promptSource(), { urlPolicy: httpsOnly }));
  const passage = createMemo(() => parsePassage(readOwn(w.config(), 'passage')));
  const flags = createMemo(() => passage().words.map((_, i) => picked().includes(i)));
  const marks = createMemo(() => (checked() ? markWords(passage().words, flags()) : []));
  const score = createMemo(() => {
    const m = marks();
    return {
      hits: m.filter((x) => x === 'hit').length,
      total: passage().words.filter((x) => x.target).length,
      wrong: m.filter((x) => x === 'wrong').length,
    };
  });
  const status = () => (checked() ? w.text('status.result', score()) : '');

  w.state({
    save: () => ({ picked: picked(), checked: checked() }),
    restore: (model) => {
      setPicked(model.picked);
      setChecked(model.checked);
      if (!model.checked) w.resumeAttempt();
    },
  });

  function toggle(i) {
    w.beginAttempt();
    setPicked((now) =>
      now.includes(i) ? now.filter((x) => x !== i) : [...now, i].sort((a, b) => a - b),
    );
    w.save();
  }

  function check() {
    w.beginAttempt();
    setChecked(true);
    const { hits, total, wrong } = score();
    // As mcq does: one judgement per word, since leaving a non-target alone is a right call.
    passage().words.forEach((word, i) => {
      w.record('item.responded', {
        itemId: `word-${i}`,
        itemKind: 'choice',
        response: flags()[i],
        judgement: flags()[i] === word.target ? 'correct' : 'incorrect',
      });
    });
    w.record('result.scored', {
      score: total === 0 ? 0 : Math.max(0, hits - wrong) / total,
      complete: true,
    });
    w.endAttempt();
    w.announce(status());
    w.save();
  }

  return (
    <>
      <p class="prompt" part="prompt">
        {prompt()}
      </p>
      <WordPick
        lead={passage().before}
        words={passage().words}
        picked={flags()}
        marks={marks()}
        locked={checked()}
        groupLabel={w.text('passage.label')}
        markLabels={{
          hit: w.text('mark.hit'),
          missed: w.text('mark.missed'),
          wrong: w.text('mark.wrong'),
        }}
        checkLabel={w.text('action.check')}
        status={status()}
        onToggle={toggle}
        onCheck={check}
      />
    </>
  );
}

const AcmeWordPick = defineSolidWidget(
  {
    name: suggestedTagName,
    capabilities,
    schema: formSchema,
    validate,
    // A passage with no [target] has nothing to find.
    extraChecks: (config) =>
      parsePassage(readOwn(config, 'passage') ?? '').words.some((x) => x.target)
        ? []
        : [{ pointer: '/passage', key: 'check.noTargets' }],
    catalog: en,
    state,
    focusTarget: '.word[tabindex="0"]',
  },
  Activity,
  { styles: [STYLES] },
);

export { AcmeWordPick as WidgetClass };
