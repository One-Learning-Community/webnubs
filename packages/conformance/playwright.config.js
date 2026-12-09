// Three browser engines, one per project, all running the same specs.
//
// The project's browser-support claim is Chromium, Firefox, and WebKit. A suite
// that runs one of them quietly narrows the claim to that one, and nothing in the
// output would say so — the report would read "passed" either way. So all three
// are declared here rather than left to a CI matrix, because a third party running
// `npx @webnubs/conformance ./their-widget.js` gets whatever this file says and
// never sees our CI configuration.
//
// Each project gets its own port and its own server process. A shared port would
// serialise the three runs on one server, and the suite's whole value is that it
// is cheap enough for a third party to run on every commit.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const PACKAGE_ROOT = dirname(fileURLToPath(import.meta.url));

/**
 * The built studio application the policy and accessibility gates drive.
 *
 * RESOLVED HERE AND PASSED AS A FLAG, WHICH IS WHY THOSE TWO GATES CAN EXIST AT ALL.
 * `.dependency-cruiser.cjs` forbids this package importing `@webnubs/studio-editor`;
 * the studio's demonstration application is therefore SERVED rather than imported,
 * and the path below is the only place in this package that names it.
 *
 * ABSENT ON A THIRD PARTY'S MACHINE, AND THAT IS THE ORDINARY CASE RATHER THAN AN
 * ERROR. Somebody running `npx @webnubs/conformance ./their-widget.js` has this
 * package's published files and no `apps/` directory above them. The flag is omitted
 * when the directory is missing, so their listener starts and their run grades their
 * widget; the two studio specs then skip, because they grade our studio and not
 * theirs.
 *
 * A SKIP IS A HOLE, SO IT IS CLOSED FROM THE OTHER SIDE. The repository's own
 * `pnpm conformance` sets `WEBNUBS_REQUIRE_STUDIO_APP=1`, and under that variable the
 * studio specs fail rather than skip when the application is missing. Without it a
 * forgotten `pnpm --filter @webnubs/studio-harness build` would turn both gates green
 * by removing them, which is the failure this phase has found once per plan.
 */
export const STUDIO_APP_ROOT = resolve(PACKAGE_ROOT, '../../apps/studio-harness/dist');

/** Whether the built application is on disk. */
export const STUDIO_APP_BUILT = existsSync(join(STUDIO_APP_ROOT, 'index.html'));

/** The environment variable that turns a missing application from a skip into a failure. */
export const REQUIRE_STUDIO_APP_ENV = 'WEBNUBS_REQUIRE_STUDIO_APP';

/**
 * One port per engine. The chromium port is also the default `pnpm serve` port, so
 * a debugging session and a chromium run are looking at the same URL.
 */
export const PORTS = Object.freeze({
  chromium: 4173,
  firefox: 4174,
  webkit: 4175,
});

const engines = Object.entries(PORTS);

/**
 * A path, quoted for the shell that is going to run the command it lands in.
 *
 * WHO CONSUMES THIS STRING IS THE WHOLE POINT, AND IT IS NOT NODE. `webServer.command`
 * is typed `command: string` in Playwright 1.62.1 — there is no array form to escape
 * into — and the runner spawns it with `shell: true`, which on this platform means
 * `/bin/sh -c <command>`. So `sh` decides where one argument ends and the next begins,
 * and `sh`'s quoting rules are the ones that apply. Not JSON's.
 *
 * `JSON.stringify` STOOD HERE AND THAT IS THE DEFECT THIS REPLACES (review finding
 * IN-06). It emits a DOUBLE-quoted string, and inside double quotes `sh` still expands
 * `$`, a backtick, and a backslash. A checkout under `~/src/$work` or a directory whose
 * name carries a backtick would hand the server a DIFFERENT directory from the one
 * `existsSync` tested six lines above — the two sides agreed about the characters and
 * disagreed about what they meant. The failure is loud rather than silent (the listener
 * refuses to start, or `/app/` serves its refusal), which makes this robustness rather
 * than a hazard; it is still two components disagreeing about one string.
 *
 * Single quotes suspend every expansion `sh` performs. The single quote itself is the
 * one character they cannot carry, so it is closed, escaped outside the quoting, and
 * reopened — the standard `'\''` sequence, and the only escape needed here precisely
 * because nothing else survives inside single quotes to need one.
 *
 * DO NOT TIDY THIS BACK INTO `JSON.stringify`. It reads like a serializer written the
 * long way round. It is a serializer written for a different consumer, and the familiar
 * one is wrong for this consumer in a way no type checker can see.
 *
 * @param {string} value An absolute path.
 * @returns {string} The path as a single `sh` word.
 */
const shellQuote = (value) => `'${value.replaceAll("'", "'\\''")}'`;

export default defineConfig({
  testDir: './tests',
  // No watch mode anywhere: a conformance result is a claim about a commit, and a
  // watcher makes it a claim about whatever was on disk at an unrecorded moment.
  fullyParallel: true,
  // F-88: the three engines share one worker pool. Uncapped (half the cores), the webkit
  // run-mode matrix, four whole suite runs in one test, once starved past its 300 s budget on
  // a loaded machine while passing in 14-24 s alone. A cap bounds the contention the suite
  // itself adds. Synthetic load (CPU at load average 170, and vitest beside it) did not
  // reproduce that failure on 2026-09-30, so this is a bound, not a measured cure. The CLI's
  // --workers still overrides it.
  workers: 6,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list']],

  // `webServer` accepts an array, which is what lets each project have its own
  // server rather than all three contending for one. The readiness URL is the
  // harness page itself, so a server that starts but cannot generate the page
  // fails here instead of producing three identical inscrutable test failures.
  webServer: engines.map(([, port]) => ({
    command:
      `node src/server.js --port ${port}` +
      (STUDIO_APP_BUILT ? ` --app-root ${shellQuote(STUDIO_APP_ROOT)}` : ''),
    url: `http://127.0.0.1:${port}/harness.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    stdout: 'ignore',
    stderr: 'pipe',
  })),

  projects: engines.map(([browserName, port]) => ({
    name: browserName,
    use: {
      browserName,
      baseURL: `http://127.0.0.1:${port}`,
    },
  })),
});
