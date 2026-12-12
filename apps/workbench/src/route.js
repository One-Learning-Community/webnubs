// Where the page is, in the address: `#/form`, `#/form/<field pointer>`, `#/variations`,
// `#/variations/<example id>`. A reload keeps your place, and the browser's back button works.

/** @typedef {{tab: 'form' | 'variations', target: string}} Route */

/**
 * @param {string} hash `location.hash`.
 * @returns {Route}
 */
export function parseRoute(hash) {
  const match = /^#\/(form|variations)(\/.*)?$/.exec(hash);
  if (match === null) return { tab: 'form', target: '' };
  const rest = match[2] ?? '';
  if (match[1] === 'form') return { tab: 'form', target: rest };
  return { tab: 'variations', target: decodeURIComponent(rest.slice(1)) };
}

/**
 * @param {Route} route
 * @returns {string}
 */
export function routeHash({ tab, target }) {
  if (tab === 'form') return `#/form${target}`;
  return target === '' ? '#/variations' : `#/variations/${encodeURIComponent(target)}`;
}
