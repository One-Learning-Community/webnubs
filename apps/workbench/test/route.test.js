// Where the page is, kept in the address so a reload keeps your place.
import { describe, expect, it } from 'vitest';

import { parseRoute, routeHash } from '../src/route.js';

describe('the route', () => {
  it.each([
    ['', { tab: 'form', target: '' }],
    ['#/form', { tab: 'form', target: '' }],
    ['#/form/properties/a~1b', { tab: 'form', target: '/properties/a~1b' }],
    ['#/variations', { tab: 'variations', target: '' }],
    ['#/variations/answered-wrong', { tab: 'variations', target: 'answered-wrong' }],
    ['#/elsewhere', { tab: 'form', target: '' }],
  ])('%s reads as %o', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it('writes back what it reads', () => {
    for (const route of [
      { tab: 'form', target: '/properties/statement' },
      { tab: 'variations', target: 'fresh' },
      { tab: 'variations', target: '' },
    ]) {
      expect(parseRoute(routeHash(route))).toEqual(route);
    }
  });
});
