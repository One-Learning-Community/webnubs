// Self-test with real content. The conformance suite mounts a leaf widget with no
// configuration, so it never sees the sorting UI; this script does, in all three
// engines: keyboard model, pointer placement, drag, scoring telemetry, state
// round-trip, and an axe-core pass over the configured states.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const moduleFile = process.argv[2] ?? 'dist/1.0.1/two-bucket-sort.js';
const config = JSON.parse(readFileSync(join(root, 'examples', 'fruit-or-vegetable.json'), 'utf8'));

const page = `<!doctype html><html lang="en"><head><title>self test</title></head><body><header><h1>Self test</h1></header><main id="mount"></main>
<script type="module">
  import { WidgetClass, suggestedTagName } from '/widget.js';
  const events = [], announcements = [], writes = [];
  let stored;
  const services = {
    async readState() { return stored ? { ok: true, found: true, value: stored } : { ok: true, found: false }; },
    async writeState(scope, value) { stored = structuredClone(value); writes.push(value); return { ok: true }; },
    recordEvent(e) { events.push(structuredClone(e)); },
    announce(m) { announcements.push(m); },
  };
  const mount = document.getElementById('mount');
  mount.addEventListener('webnubs:host', (event) => {
    event.detail.version = '0.4.0-draft';
    event.detail.connect = async () => Object.freeze({ ...services });
    event.stopPropagation();
  });
  customElements.define(suggestedTagName, WidgetClass);
  window.__mount = () => {
    const el = document.createElement(suggestedTagName);
    el.contentLanguage = 'en'; el.reducedMotion = false; el.contrast = 'no-preference';
    el.config = ${JSON.stringify(config)};
    mount.replaceChildren(el);
    return el;
  };
  window.__log = { events, announcements, writes };
  window.__el = window.__mount();
</script></body></html>`;

const server = createServer((req, res) => {
  if (req.url === '/widget.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    res.end(readFileSync(join(root, moduleFile)));
  } else {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(page);
  }
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;

let failures = 0;
const check = (name, cond, extra = '') => {
  if (!cond) failures += 1;
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
};

const choose = (p, item, category) =>
  p.locator('acme-two-bucket-sort li.card', { hasText: item }).getByRole('radio', { name: category }).click();

const activeKey = (p) =>
  p.evaluate(() => window.__el.shadowRoot.activeElement?.dataset?.focusKey ?? null);

for (const [name, engine] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  console.log(`\n== ${name}`);
  const browser = await engine.launch();
  const p = await (await browser.newContext()).newPage();
  await p.goto(url);
  await p.waitForFunction(() => window.__el?.shadowRoot?.querySelector('.choice'));

  const axe1 = await new AxeBuilder({ page: p }).analyze();
  check('axe initial render', axe1.violations.length === 0, axe1.violations.map((v) => v.id).join(','));

  // Keyboard: focus() lands on the first item's first radio; one tab stop per item.
  const moved = await p.evaluate(() => window.__el.focus());
  check('focus() returns true', moved === true);
  check('focus on first radio', (await activeKey(p)) === 'apple\u0000fruit');
  const tabStops = await p.evaluate(
    () => window.__el.shadowRoot.querySelectorAll('.card [tabindex="0"]').length,
  );
  check('one tab stop per item', tabStops === 6, String(tabStops));

  await p.keyboard.press('ArrowRight');
  check('ArrowRight selects next and keeps focus', (await activeKey(p)) === 'apple\u0000vegetable');
  await p.keyboard.press('ArrowRight');
  check('ArrowRight wraps to first', (await activeKey(p)) === 'apple\u0000fruit');
  await p.keyboard.press('ArrowLeft');
  check('ArrowLeft wraps to last', (await activeKey(p)) === 'apple\u0000vegetable');
  await p.keyboard.press('Home');
  check('Home moves to first', (await activeKey(p)) === 'apple\u0000fruit');
  await p.keyboard.press('End');
  check('End moves to last', (await activeKey(p)) === 'apple\u0000vegetable');
  await p.keyboard.press('Home');
  const appleZone = await p.evaluate(
    () => window.__el.shadowRoot.querySelector('[data-focus-key^="apple"]').closest('.zone').dataset.zone,
  );
  check('apple now in Fruit bucket', appleZone === 'fruit', appleZone);

  // Tab to the next item's radio group.
  await p.keyboard.press('Tab');
  const afterTab = await activeKey(p);
  check('Tab leaves the radio group', name === 'webkit' ? afterTab !== 'apple\u0000fruit' : afterTab !== null && !afterTab.startsWith('apple'), afterTab);

  // Pointer: click a category.
  await choose(p, 'Carrot', 'Vegetable');
  // Pointer: drag a card onto a bucket.
  const card = p.locator('acme-two-bucket-sort li.card', { hasText: 'Banana' });
  await card.dragTo(p.locator('acme-two-bucket-sort .zone[data-zone="fruit"]'));
  const bananaZone = await p.evaluate(
    () => window.__el.shadowRoot.querySelector('[data-focus-key^="banana"]').closest('.zone').dataset.zone,
  );
  check('drag places banana in Fruit', bananaZone === 'fruit', bananaZone);

  // Place the rest by clicking; get one wrong on purpose.
  for (const label of ['Broccoli', 'Cherry', 'Potato']) await choose(p, label, 'Vegetable');
  const axe2 = await new AxeBuilder({ page: p }).analyze();
  check('axe after sorting', axe2.violations.length === 0, axe2.violations.map((v) => v.id).join(','));

  await p.locator('acme-two-bucket-sort button', { hasText: 'Check answers' }).click();
  const log = await p.evaluate(() => window.__log);
  const verbs = log.events.map((e) => e.verb);
  check('one attempt.started first', verbs[0] === 'attempt.started' && verbs.filter((v) => v === 'attempt.started').length === 1, verbs.join(','));
  check('six item.responded', verbs.filter((v) => v === 'item.responded').length === 6);
  const scored = log.events.find((e) => e.verb === 'result.scored');
  check('score 5/6 complete', scored && Math.abs(scored.payload.score - 5 / 6) < 1e-9 && scored.payload.complete === true, JSON.stringify(scored));
  check('announcement made', log.announcements.length === 1, JSON.stringify(log.announcements));
  check('state written', log.writes.length > 0 && log.writes.at(-1).stateVersion === 1);

  const axe3 = await new AxeBuilder({ page: p }).analyze();
  check('axe after checking', axe3.violations.length === 0, axe3.violations.map((v) => v.id).join(','));

  // Reload-equivalent: remount against the same store; state restores, no new attempt.
  const before = log.events.length;
  await p.evaluate(() => { window.__el = window.__mount(); });
  await p.waitForFunction(() => window.__el.shadowRoot.querySelector('.summary'));
  const after = await p.evaluate(() => window.__log.events.length);
  check('restored checked state, no new events', after === before);

  // Try again → new attempt on next interaction.
  await p.locator('acme-two-bucket-sort button', { hasText: 'Try again' }).click();
  await choose(p, 'Apple', 'Fruit');
  const verbs2 = (await p.evaluate(() => window.__log.events)).map((e) => e.verb);
  check('second attempt.started after retry', verbs2.filter((v) => v === 'attempt.started').length === 2);

  // Config replacement in place, focus not stolen.
  await p.evaluate(() => { document.body.focus(); window.__el.config = { ...window.__el.config, prompt: 'Changed' }; });
  const prompt = await p.evaluate(() => window.__el.shadowRoot.querySelector('.prompt').textContent);
  check('config replaced in place', prompt === 'Changed');

  await browser.close();
}

server.close();
console.log(failures === 0 ? '\nALL OK' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
