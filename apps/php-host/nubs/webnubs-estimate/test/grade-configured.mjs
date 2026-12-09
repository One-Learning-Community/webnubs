// Grade A11Y-020 over the CONFIGURED widget, in Chromium, Firefox and WebKit.
//
//   node test/grade-configured.mjs
//
// The conformance CLI mounts a leaf widget with no config, because the suite refuses to
// invent a config shape, so it can only grade this widget's pre-config notice. This script
// hands the suite's own exported tier the seeded config, through the suite's own server.
// It adds no rule configuration and grades nothing the tier would not.
//
// The suite is reached by path from this repository (packages/conformance), not installed.

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import playwright from 'playwright';

import { startServer } from '../../../../../packages/conformance/src/server.js';
import { assertAutomatedAccessibility } from '../../../../../packages/conformance/src/assertions/index.js';

const NUB_DIR = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const WIDGET = `${NUB_DIR}/webnubs-estimate.js`;
const WIDGET_URL = '/widget/webnubs-estimate.js';
const SEED = '260925';
const ENGINES = (process.env.NUB_ENGINES ?? 'chromium,firefox,webkit')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

// The config DemoContentSeeder gives the estimation-demo page.
const CONFIG = {
    prompt: 'Estimate the distance around the Earth at the equator.',
    answer: 40075,
    tolerance: 2000,
    unit: 'km',
};

const server = await startServer({ port: 0, widget: WIDGET, widgetRoot: NUB_DIR });
const outcomes = [];

try {
    for (const engine of ENGINES) {
        const browser = await playwright[engine].launch();
        try {
            const context = await browser.newContext({ baseURL: server.url });
            try {
                const result = await assertAutomatedAccessibility(context, WIDGET_URL, {
                    seed: SEED,
                    engine,
                    config: CONFIG,
                });
                const detail = result.detail ?? {};
                outcomes.push(result.outcome);
                console.log(`${engine}\t${result.requirementId}: ${result.outcome}`);
                if (typeof detail === 'string') {
                    console.log(`\t${detail}`);
                } else {
                    console.log(`\tstatesReached: ${JSON.stringify(detail.statesReached ?? [])}`);
                    console.log(`\tpassedNodes: ${detail.passedNodes}`);
                    if (detail.violations) {
                        console.log(`\tviolations: ${JSON.stringify(detail.violations)}`);
                    }
                    if (result.outcome !== 'pass') console.log(`\t${JSON.stringify(detail)}`);
                }
            } finally {
                await context.close();
            }
        } finally {
            await browser.close();
        }
    }
} finally {
    await server.close();
}

process.exitCode =
    outcomes.length === ENGINES.length && outcomes.every((o) => o === 'pass') ? 0 : 1;
