// The publish transport: one PUT and its outcome. It imports nothing, so node can test it.
//
// It NEVER THROWS. Every outcome is a value:
//   {ok: true}                                   only a 200 whose body is exactly {ok: true}
//   {ok: false, reason, problems: [...]}         a 200 refusal of exactly that shape, passed through
//   {ok: false, reason: 'transport', status}     everything else: another status, another shape,
//                                                a body that is not JSON, a rejected fetch (status null)

/**
 * Thrown by the page's publish function for any outcome that is not `{ok: true}`, carrying it.
 *
 * FormRoot announces "Content published." after ANY publish that resolves; a rejected one
 * announces nothing and reaches Vue's error handler, which swallows this brand because the page
 * has already rendered the refusal itself.
 */
export class PublishRefused extends Error {
  /** @param {{ok: false, reason: string, problems?: Array<{pointer: string, message: string}>, status?: number | null}} outcome */
  constructor(outcome) {
    super(`not published: ${outcome?.reason}`);
    this.name = 'PublishRefused';
    this.outcome = outcome;
  }
}

/**
 * @param {typeof fetch} fetchImpl
 * @param {{url: string, csrfToken: string}} target
 * @param {{config: unknown, configVersion: number, tokens?: Record<string, string>}} body
 *   `tokens` is sent only when given: absent, the server keeps the entry's stored ones.
 * @returns {Promise<{ok: true} | {ok: false, reason: string, problems?: Array<{pointer: string, message: string}>, status?: number | null}>}
 */
export async function saveEntry(fetchImpl, target, { config, configVersion, tokens }) {
  let response;
  try {
    response = await fetchImpl(target.url, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': target.csrfToken,
      },
      body: JSON.stringify(tokens === undefined ? { config, configVersion } : { config, configVersion, tokens }),
    });
  } catch {
    return transport(null);
  }

  const status = typeof response?.status === 'number' ? response.status : null;
  if (status !== 200) return transport(status);

  let body;
  try {
    body = await response.json();
  } catch {
    return transport(status);
  }

  if (isPlainObject(body) && hasExactly(body, ['ok']) && body.ok === true) return { ok: true };
  if (isRefusal(body)) {
    return {
      ok: false,
      reason: body.reason,
      problems: body.problems.map(({ pointer, message }) => ({ pointer, message })),
    };
  }
  return transport(status);
}

function transport(status) {
  return { ok: false, reason: 'transport', status };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasExactly(object, keys) {
  const own = Object.keys(object).sort();
  return own.length === keys.length && [...keys].sort().every((key, i) => own[i] === key);
}

function isRefusal(body) {
  return (
    isPlainObject(body) &&
    hasExactly(body, ['ok', 'reason', 'problems']) &&
    body.ok === false &&
    typeof body.reason === 'string' &&
    body.reason !== '' &&
    Array.isArray(body.problems) &&
    body.problems.every(
      (p) =>
        isPlainObject(p) &&
        hasExactly(p, ['pointer', 'message']) &&
        typeof p.pointer === 'string' &&
        typeof p.message === 'string',
    )
  );
}
