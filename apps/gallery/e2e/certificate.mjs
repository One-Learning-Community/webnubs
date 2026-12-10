// A throwaway self-signed certificate for the test server. Run by the web server command
// in `playwright.config.js` just before the server starts, rather than as Playwright's
// global setup, because Playwright starts the web server first.
//
// WHY HTTPS AT ALL. Content image addresses must be https (the validator says so, and is
// not loosened for tests), and the editor builds an image's address from its own page
// address. Served over http, a picked image could never be valid. The key and
// certificate live in `test-results/`, last a day, and are never committed.

import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const KEY = fileURLToPath(new URL('../test-results/tls/key.pem', import.meta.url));
export const CERT = fileURLToPath(new URL('../test-results/tls/cert.pem', import.meta.url));

export default function makeCertificate() {
  mkdirSync(fileURLToPath(new URL('../test-results/tls/', import.meta.url)), { recursive: true });
  try {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-keyout',
        KEY,
        '-out',
        CERT,
      ],
      { stdio: 'pipe' },
    );
  } catch (error) {
    throw new Error(
      'The browser tests serve over https and need `openssl` to make a throwaway certificate. ' +
        'Install it, or put it on the PATH.',
      { cause: error },
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) makeCertificate();
