import { describe, expect, it } from 'vitest';

import { walkthroughSteps } from '../walkthrough/steps.js';

const steps = (...lines) => walkthroughSteps(lines.join('\n'));

describe('walkthroughSteps', () => {
  it('keeps the page’s order across commands, files and settings', () => {
    expect(
      steps(
        '# Page',
        '```sh walkthrough',
        'composer require a/b',
        'php artisan migrate',
        '```',
        'Save this:',
        '<<< @/walkthrough/get-started/routes/web.php',
        '```ini walkthrough',
        'APP_URL=http://localhost:8000',
        '```',
        '```sh walkthrough',
        'php artisan last',
        '```',
      ),
    ).toEqual([
      { kind: 'run', command: 'composer require a/b' },
      { kind: 'run', command: 'php artisan migrate' },
      {
        kind: 'file',
        source: 'walkthrough/get-started/routes/web.php',
        target: 'routes/web.php',
      },
      { kind: 'env', name: 'APP_URL', value: 'http://localhost:8000' },
      { kind: 'run', command: 'php artisan last' },
    ]);
  });

  it('joins a command continued over lines', () => {
    expect(steps('```sh walkthrough', 'npm install \\', '  one \\', '  two', '```')).toEqual([
      { kind: 'run', command: 'npm install one two' },
    ]);
  });

  it('ignores blank lines, comments and every other block', () => {
    expect(
      steps(
        '```sh walkthrough',
        '# what this does',
        '',
        'one',
        '```',
        '```sh',
        'not me',
        '```',
        '```php',
        '<<< @/walkthrough/get-started/inside-a-block.php',
        '```',
      ),
    ).toEqual([{ kind: 'run', command: 'one' }]);
  });

  it('ignores an include from anywhere else, and the display options of its own', () => {
    expect(
      steps(
        '<<< @/guide/other.php',
        '<<< @/walkthrough/get-started/config/a.php{3,4} [config/a.php]',
      ),
    ).toEqual([
      { kind: 'file', source: 'walkthrough/get-started/config/a.php', target: 'config/a.php' },
    ]);
  });

  it('refuses a walkthrough block it cannot run', () => {
    expect(() => steps('```php walkthrough', 'echo 1;', '```')).toThrow(/php/);
    expect(() => steps('```sh walkthrough', 'one')).toThrow(/never closed/);
  });
});
