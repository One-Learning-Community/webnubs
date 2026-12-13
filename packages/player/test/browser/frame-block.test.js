import { afterEach, describe, expect, it, vi } from 'vitest';

import { readFrameBlock, reportFrameFailure } from '../../src/frame-block.js';

function frameDocument(block) {
  const data = document.createElement('script');
  data.type = 'application/json';
  data.setAttribute('data-grout-data', '');
  data.textContent = JSON.stringify(block);
  const status = document.createElement('p');
  status.setAttribute('data-grout-status', '');
  document.body.replaceChildren(data, status);
}

afterEach(() => document.body.replaceChildren());

describe('the frame document block', () => {
  it('reads a dataFormat 1 block', () => {
    frameDocument({ dataFormat: 1, frame: { hostOrigin: 'https://h.test' } });
    const read = readFrameBlock(document);
    expect(read.ok).toBe(true);
    expect(read.block.frame.hostOrigin).toBe('https://h.test');
  });

  it('refuses dataFormat 2 and says so in the status line', () => {
    frameDocument({ dataFormat: 2 });
    const read = readFrameBlock(document);
    expect(read.ok).toBe(false);
    reportFrameFailure(document.querySelector('[data-grout-status]'), read.error);
    const status = document.querySelector('[data-grout-status]');
    expect(status.textContent).toBe('boot failed: unsupported data format 2');
    expect(status.dataset.ok).toBe('false');
  });

  it('refuses a missing block and a non-JSON block', () => {
    document.body.replaceChildren();
    expect(readFrameBlock(document).ok).toBe(false);
    frameDocument({});
    document.querySelector('[data-grout-data]').textContent = '{nope';
    expect(readFrameBlock(document).ok).toBe(false);
  });

  it('survives a missing status line, logging the original error', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('the real one');
    expect(() => reportFrameFailure(null, error)).not.toThrow();
    expect(log).toHaveBeenCalledWith('[grout-host]', error);
    log.mockRestore();
  });
});
