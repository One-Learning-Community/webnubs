// grout-embed.js in Chromium, Firefox and WebKit, against fixture pages and fake endpoints.
//
//   node --test tests/js/embed.browser.mjs          (from apps/php-host)
//
// The wrapper is built into a temp directory exactly as `grout:runtime` builds it, and served
// with the fixture pages by a loopback node server. Every response carries
// Access-Control-Allow-Origin: *, because the sandboxed frame's origin is opaque and its module
// loads are cross-origin (what Herd's nginx does for /grout/ in frame mode). The frame fixture
// stands in for frame-boot.js and exposes its port adapter, so each case drives the frame with
// `frame.evaluate` and observes the outer page.
//
// NEVER `page.waitForFunction` (see author-page.browser.mjs): waiting is polling from node.

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, normalize, sep } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import playwright from 'playwright';

import { buildEmbed } from '../../scripts/build-embed.mjs';

const WORKSPACE = fileURLToPath(new URL('../../../../', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./support/embed-fixture/', import.meta.url));
const ENGINES = ['chromium', 'firefox', 'webkit'];

let outDir;
let server;
let base;
/** What the fake endpoints saw, and how many 401s they still owe. */
const endpoint = { requests: [], reject401: 0 };

async function poll(read, until, what, deadlineMs = 5000) {
  const end = Date.now() + deadlineMs;
  let last;
  while (Date.now() < end) {
    last = await read();
    if (until(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`${what}: still ${JSON.stringify(last)}`);
}

function serve(request, response) {
  const url = new URL(request.url, base);
  const path = decodeURIComponent(url.pathname);
  const headers = { 'Access-Control-Allow-Origin': '*' };

  if (path.startsWith('/grout/')) {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      endpoint.requests.push({ method: request.method, path, auth: request.headers.authorization ?? null, cookie: request.headers.cookie ?? null, body });
      if (endpoint.reject401 > 0) {
        endpoint.reject401 -= 1;
        response.writeHead(401, { ...headers, 'Content-Type': 'application/json' });
        response.end('{"ok":false,"code":"unauthenticated"}');
        return;
      }
      if (path.startsWith('/grout/state/')) {
        response.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
        response.end(request.method === 'GET' ? '{"ok":true,"found":false}' : '{"ok":true}');
        return;
      }
      response.writeHead(204, headers);
      response.end();
    });
    return;
  }

  let file;
  if (path === '/grout-embed.js') file = join(outDir, 'grout-embed.js');
  else if (path === '/outer.html' || path === '/frame.html') file = join(FIXTURE, path.slice(1));
  else if (path.startsWith('/ws/')) {
    file = normalize(join(WORKSPACE, path.slice(4)));
    if (!file.startsWith(WORKSPACE.endsWith(sep) ? WORKSPACE : WORKSPACE + sep)) file = null;
  }
  if (!file || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
    response.writeHead(404, headers);
    response.end();
    return;
  }
  if (path === '/frame.html') headers['Content-Security-Policy'] = 'sandbox allow-scripts';
  headers['Content-Type'] = file.endsWith('.html') ? 'text/html' : 'text/javascript';
  response.writeHead(200, headers);
  response.end(readFileSync(file));
}

before(async () => {
  outDir = mkdtempSync(join(tmpdir(), 'grout-embed-browser-'));
  await buildEmbed({ workspace: WORKSPACE, outDir });
  server = createServer(serve);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server?.close(resolve));
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

/** The content frame of the iframe inside container `#c<index>`. */
async function frameOf(page, index) {
  const handle = await poll(() => page.$(`#c${index} iframe`), Boolean, `no iframe in #c${index}`);
  const frame = await poll(() => handle.contentFrame(), Boolean, `iframe #c${index} has no frame`);
  await poll(() => frame.evaluate(() => window.booted === true).catch(() => false), Boolean, `frame #c${index} never booted`);
  return frame;
}

for (const engine of ENGINES) {
  describe(`grout-embed.js in ${engine}`, () => {
    let browser;
    before(async () => {
      browser = await playwright[engine].launch();
    });
    after(async () => {
      await browser?.close();
    });

    async function open() {
      endpoint.requests = [];
      endpoint.reject401 = 0;
      const page = await browser.newPage();
      const consoleLines = [];
      page.on('console', (message) => consoleLines.push({ type: message.type(), text: message.text() }));
      await page.goto(`${base}/outer.html`);
      await poll(() => page.evaluate(() => window.booted === true), Boolean, 'the outer fixture never booted');
      return { page, consoleLines };
    }

    it('answers a hello only from its own frame', async () => {
      const { page } = await open();
      await page.evaluate(() => window.mount(0, '/frame.html?hello=0'));
      const frame = await frameOf(page, 0);
      await page.evaluate(() => window.postMessage({ kind: 'grout:frame-hello', version: 1 }, '*'));
      await new Promise((resolve) => setTimeout(resolve, 300));

      assert.deepEqual(await page.evaluate(() => window.log), []);
      assert.equal(await frame.evaluate(() => window.portReceived), false);
      await page.close();
    });

    it('refuses an unsupported version visibly and sends no port', async () => {
      const { page, consoleLines } = await open();
      await page.evaluate(() => window.mount(0, '/frame.html?v=2'));
      const frame = await frameOf(page, 0);
      const error = await poll(() => page.textContent('#c0 [data-grout-embed-error]').catch(() => null), Boolean, 'no visible error');

      assert.match(error, /version 2/);
      assert.equal(await frame.evaluate(() => window.portReceived), false);
      assert.equal(consoleLines.filter((line) => line.type === 'error' && /version 2/.test(line.text)).length, 1);
      await page.close();
    });

    it('closes the open session when a later hello is refused for its version', async () => {
      const { page } = await open();
      await page.evaluate(() => window.mount(0));
      const frame = await frameOf(page, 0);
      await poll(() => frame.evaluate(() => window.link !== undefined), Boolean, 'the frame never got its port');
      await frame.evaluate(() => parent.postMessage({ kind: 'grout:frame-hello', version: 2 }, '*'));
      await poll(() => page.textContent('#c0 [data-grout-embed-error]').catch(() => null), Boolean, 'no visible error');

      const answer = await frame.evaluate(() => Promise.race([
        window.link.adapter.readState({ contentInstanceId: 'c', widgetId: 'w' }),
        new Promise((resolve) => setTimeout(() => resolve('no answer'), 1000)),
      ]));
      assert.equal(answer, 'no answer', 'the refused session still answered over its old port');
      await page.close();
    });

    it('serves state with the bearer token and refreshes it once on a 401', async () => {
      const { page } = await open();
      endpoint.reject401 = 1;
      await page.evaluate(() => window.mount(0));
      const frame = await frameOf(page, 0);
      await poll(() => frame.evaluate(() => window.link !== undefined), Boolean, 'the frame never got its port');

      const answer = await frame.evaluate(() => window.link.adapter.readState({ contentInstanceId: 'c', widgetId: 'w' }));

      assert.deepEqual(answer, { ok: true, found: false });
      assert.deepEqual(endpoint.requests.map((request) => request.auth), ['Bearer t1', 'Bearer t2']);
      assert.equal(await page.evaluate(() => window.refreshes), 1);
      assert.ok(endpoint.requests.every((request) => request.cookie === null));
      await page.close();
    });

    it('writes two frames’ announcements into one outer region, one write per task', async () => {
      const { page } = await open();
      await page.evaluate(() => (window.mount(0), window.mount(1)));
      const [first, second] = [await frameOf(page, 0), await frameOf(page, 1)];
      await poll(() => page.evaluate(() => window.log.length), (n) => n === 2, 'both frames ready');
      await page.evaluate(() => {
        window.spoken = [];
        const region = document.querySelector('[aria-live]');
        new MutationObserver(() => window.spoken.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
      });

      await first.evaluate(() => window.link.notify('announce', ['a1']));
      await second.evaluate(() => window.link.notify('announce', ['b1']));
      const spoken = await poll(() => page.evaluate(() => window.spoken), (s) => s.length >= 2, 'both announcements');

      assert.deepEqual(spoken, ['a1', 'b1']);
      assert.equal(await page.evaluate(() => document.querySelectorAll('[aria-live]').length), 1);
      await page.close();
    });

    it('speaks the same text from two frames twice, with a blank between, one write per task', async () => {
      const { page } = await open();
      await page.evaluate(() => (window.mount(0), window.mount(1)));
      const [first, second] = [await frameOf(page, 0), await frameOf(page, 1)];
      await poll(() => page.evaluate(() => window.log.length), (n) => n === 2, 'both frames ready');
      await page.evaluate(() => {
        window.spoken = [];
        const region = document.querySelector('[aria-live]');
        new MutationObserver(() => window.spoken.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
      });

      await first.evaluate(() => window.link.notify('announce', ['Correct']));
      await poll(() => page.evaluate(() => window.spoken), (s) => s.length >= 1, 'the first announcement');
      await second.evaluate(() => window.link.notify('announce', ['Correct']));
      const spoken = await poll(() => page.evaluate(() => window.spoken), (s) => s.length >= 3, 'the repeat');

      assert.deepEqual(spoken, ['Correct', '', 'Correct']);
      await page.close();
    });

    it('fits the iframe to reported heights, skips repeats, and stops a runaway loop', async () => {
      const { page, consoleLines } = await open();
      await page.evaluate(() => window.mount(0));
      const frame = await frameOf(page, 0);
      await poll(() => frame.evaluate(() => window.link !== undefined), Boolean, 'the frame never got its port');
      await page.evaluate(() => {
        window.heights = [];
        const iframe = document.querySelector('#c0 iframe');
        new MutationObserver(() => window.heights.push(iframe.style.blockSize)).observe(iframe, { attributes: true, attributeFilter: ['style'] });
      });

      for (const px of [100, 100, 240]) await frame.evaluate((h) => window.link.notify('height', [h]), px);
      const heights = await poll(() => page.evaluate(() => window.heights), (h) => h.at(-1) === '240px', 'the iframe never reached 240px');
      assert.deepEqual(heights, ['100px', '240px']);

      // A fresh frame, so its one-second window holds only these: the first 20 are followed,
      // the 21st and later are not.
      await page.evaluate(() => window.mount(1));
      const looping = await frameOf(page, 1);
      await poll(() => looping.evaluate(() => window.link !== undefined), Boolean, 'the second frame never got its port');
      await looping.evaluate(() => {
        for (let px = 300; px < 325; px += 1) window.link.notify('height', [px]);
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
      assert.equal(await page.evaluate(() => document.querySelector('#c1 iframe').style.blockSize), '319px');

      // A burst is not a loop: once the height has been quiet for a second, the frame is followed
      // again and lands on its latest height, so nothing stays clipped.
      const settled = await poll(
        () => page.evaluate(() => document.querySelector('#c1 iframe').style.blockSize),
        (h) => h === '324px',
        'the frame was never followed again after the burst settled',
      );
      assert.equal(settled, '324px');
      assert.equal(consoleLines.filter((line) => line.type === 'warning' && /height changed/.test(line.text)).length, 1);
      await page.close();
    });

    it('moves focus into the frame on request', async () => {
      const { page } = await open();
      await page.evaluate(() => window.mount(0));
      const frame = await frameOf(page, 0);
      await poll(() => frame.evaluate(() => window.link !== undefined), Boolean, 'the frame never got its port');
      await page.focus('#before');

      await page.evaluate(() => window.mounts[0].focus('start'));

      assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'IFRAME');
      assert.deepEqual(await poll(() => frame.evaluate(() => window.pushes), (p) => p.length > 0, 'no focus push'), ['focusEnter start']);
      await page.close();
    });

    it('rejects ready on a version refusal', async () => {
      const { page } = await open();
      await page.evaluate(() => window.mount(0, '/frame.html?v=2'));
      await poll(() => page.evaluate(() => window.log), (l) => l.includes('refused 0'), 'ready never rejected');
      await page.close();
    });

    it('rejects ready on a destroy before hello', async () => {
      const { page } = await open();
      await page.evaluate(() => window.mount(0, '/frame.html?hello=0'));
      await frameOf(page, 0);
      await page.evaluate(() => window.mounts[0].destroy());
      await poll(() => page.evaluate(() => window.log), (l) => l.includes('refused 0'), 'ready never rejected');
      await page.close();
    });

    it('refuses endpoints that are not on the host origin', async () => {
      const { page } = await open();
      const thrown = await page.evaluate(() => {
        const origin = location.origin;
        try {
          window.mountGroutFrame({
            container: document.getElementById('c0'),
            frameUrl: `${origin}/frame.html`,
            title: 't',
            hostOrigin: origin,
            token: 't1',
            endpoints: { stateUrl: 'https://elsewhere.example/grout/state', eventsUrl: `${origin}/grout/events`, incidentsUrl: `${origin}/grout/incidents` },
            contentInstanceId: 'c',
          });
          return null;
        } catch (error) {
          return `${error.name}: ${error.message}`;
        }
      });
      assert.match(thrown ?? '', /^TypeError: .*stateUrl/);
      assert.equal(await page.evaluate(() => document.querySelectorAll('#c0 iframe').length), 0);
      await page.close();
    });

    it('hands a frame that reloads itself a new port, and it works', async () => {
      const { page } = await open();
      await page.evaluate(() => window.mount(0, '/frame.html?reload=1'));
      const reloaded = await poll(
        async () => {
          const handle = await page.$('#c0 iframe');
          const frame = await handle?.contentFrame();
          if (!frame || !frame.url().includes('reload=done')) return null;
          return (await frame.evaluate(() => window.link !== undefined).catch(() => false)) ? frame : null;
        },
        Boolean,
        'the reloaded frame never got a port',
      );
      assert.deepEqual(await reloaded.evaluate(() => window.link.adapter.readState({ contentInstanceId: 'c', widgetId: 'w' })), { ok: true, found: false });
      assert.deepEqual(await page.evaluate(() => window.log), ['ready 0']);
      await page.close();
    });

    it('removes the frame on destroy', async () => {
      const { page } = await open();
      await page.evaluate(() => window.mount(0));
      await frameOf(page, 0);

      await page.evaluate(() => window.mounts[0].destroy());

      assert.equal(await page.evaluate(() => document.querySelectorAll('#c0 iframe').length), 0);
      await page.close();
    });
  });
}
