// tests/js/archive-install.test.mjs — run from apps/php-host: node --test tests/js/archive-install.test.mjs
//
// A real `pnpm pack` tarball of @webnubs/widget-mcq, pinned by its npm-style sha512 integrity,
// installs through the PHP package's `webnubs:install --archive`. Run by hand rather than in CI:
// it needs pnpm, php and a built widget. The app runs against a scratch sqlite database and a
// scratch storage path (LARAVEL_STORAGE_PATH), so the dev database and public/ are untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const MCQ = fileURLToPath(new URL('../../../../widgets/mcq/', import.meta.url));

test('a packed @webnubs/widget-mcq tarball installs through webnubs:install --archive', () => {
    const scratch = mkdtempSync(join(tmpdir(), 'grout-archive-install-'));
    try {
        assert.ok(existsSync(join(MCQ, 'dist')), 'widgets/mcq is not built (run pnpm build there)');

        const packed = spawnSync('pnpm', ['pack', '--pack-destination', scratch], {
            cwd: MCQ,
            encoding: 'utf8',
        });
        assert.equal(packed.status, 0, packed.stderr);
        const tarballs = readdirSync(scratch).filter((file) => file.endsWith('.tgz'));
        assert.equal(tarballs.length, 1, `expected one tarball, found ${tarballs}`);
        const archive = join(scratch, tarballs[0]);
        const integrity = `sha512-${createHash('sha512').update(readFileSync(archive)).digest('base64')}`;

        const storage = join(scratch, 'storage');
        for (const dir of [
            'app/public',
            'app/private',
            'framework/cache/data',
            'framework/sessions',
            'framework/views',
            'logs',
        ]) {
            mkdirSync(join(storage, dir), { recursive: true });
        }
        const database = join(scratch, 'scratch.sqlite');
        writeFileSync(database, '');
        const env = {
            ...process.env,
            APP_ENV: 'testing',
            DB_CONNECTION: 'sqlite',
            DB_DATABASE: database,
            LARAVEL_STORAGE_PATH: storage,
            CACHE_STORE: 'file',
            SESSION_DRIVER: 'file',
        };
        const artisan = (...args) =>
            spawnSync('php', ['artisan', ...args], { cwd: APP, env, encoding: 'utf8' });

        const migrated = artisan('migrate', '--force');
        assert.equal(migrated.status, 0, migrated.stdout + migrated.stderr);

        const installed = artisan(
            'webnubs:install',
            `--archive=${archive}`,
            `--integrity=${integrity}`,
        );
        assert.equal(installed.status, 0, installed.stdout + installed.stderr);
        assert.match(installed.stdout, /verified/i);

        // The descriptor names the build's element manifest, the copy that carries the theming
        // tokens, so the install records them (the widget theme page lists what is recorded).
        const row = spawnSync(
            'php',
            [
                '-r',
                '$p = new PDO("sqlite:" . $argv[1]); echo $p->query("select tokens from webnubs_installed_modules")->fetchColumn();',
                database,
            ],
            { encoding: 'utf8' },
        );
        assert.equal(row.status, 0, row.stderr);
        const tokens = JSON.parse(row.stdout);
        assert.ok(Array.isArray(tokens) && tokens.length > 0, `tokens are ${row.stdout}`);
    } finally {
        rmSync(scratch, { recursive: true, force: true });
    }
});
