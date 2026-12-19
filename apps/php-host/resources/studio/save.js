// The save transport: one PUT of the whole document and its outcome. It imports nothing, so node can test it.
//
// It NEVER THROWS. Every outcome is a value:
//   {ok: true}                                   only a 200 whose body is exactly {ok: true}
//   {ok: false, reason, message?, problems}      a 200 refusal of that shape (rule and message
//                                                optional), passed through with whole-document pointers
//   {ok: false, reason: 'transport', status}     everything else: another status, another shape,
//                                                a body that is not JSON, a rejected fetch (status null)

/**
 * Send the whole content document, `{widgets, metadata?}`, as the draft.
 *
 * @param {typeof fetch} fetchImpl
 * @param {{url: string, csrfToken: string}} target
 * @param {{widgets: unknown[], metadata?: object}} content
 * @returns {Promise<{ok: true} | {ok: false, reason: string, problems?: Array<{pointer: string, message: string}>, status?: number | null}>}
 */
export async function saveContent(fetchImpl, target, content) {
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
      body: JSON.stringify({ content }),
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
      ...(typeof body.message === 'string' ? { message: body.message } : {}),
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

/** Keys a refusal may carry beyond `{ok, reason, problems}`: the host's rule and its sentence. */
const REFUSAL_EXTRAS = ['rule', 'message'];
/** Keys a problem may carry beyond `{pointer, message}`. */
const PROBLEM_EXTRAS = ['rule', 'widgetId'];

function hasRequiredAndOnly(object, required, optional) {
  const own = Object.keys(object);
  return required.every((key) => own.includes(key)) && own.every((key) => required.includes(key) || optional.includes(key));
}

function isRefusal(body) {
  return (
    isPlainObject(body) &&
    hasRequiredAndOnly(body, ['ok', 'reason', 'problems'], REFUSAL_EXTRAS) &&
    REFUSAL_EXTRAS.every((key) => body[key] === undefined || typeof body[key] === 'string') &&
    body.ok === false &&
    typeof body.reason === 'string' &&
    body.reason !== '' &&
    Array.isArray(body.problems) &&
    body.problems.every(
      (p) =>
        isPlainObject(p) &&
        hasRequiredAndOnly(p, ['pointer', 'message'], PROBLEM_EXTRAS) &&
        typeof p.pointer === 'string' &&
        typeof p.message === 'string',
    )
  );
}

/**
 * Discard the saved draft, so the content is its published copy again: one POST of `{}`, read
 * as a publish is. Never throws.
 *
 * @param {typeof fetch} fetchImpl
 * @param {{url: string, csrfToken: string}} target
 */
export function discardContent(fetchImpl, target) {
  return publishContent(fetchImpl, target);
}

/**
 * Publish the saved draft: one POST of `{}`. Never throws, like saveContent.
 *
 * @param {typeof fetch} fetchImpl
 * @param {{url: string, csrfToken: string}} target
 * @returns {Promise<{ok: true} | {ok: false, message?: string, problems: Array<{pointer: string, message: string}>} | {ok: false, reason: 'transport', status: number | null}>}
 */
export async function publishContent(fetchImpl, target) {
  let response;
  try {
    response = await fetchImpl(target.url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': target.csrfToken },
      body: '{}',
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
  if (isPlainObject(body) && body.ok === true) return { ok: true };
  if (isPlainObject(body) && body.ok === false && Array.isArray(body.problems)) {
    return {
      ok: false,
      ...(typeof body.message === 'string' ? { message: body.message } : {}),
      problems: body.problems
        .filter((p) => isPlainObject(p) && typeof p.pointer === 'string' && typeof p.message === 'string')
        .map(({ pointer, message }) => ({ pointer, message })),
    };
  }
  return transport(status);
}
