// The Widgets page's save: one PUT of one widget's host theme and its outcome. It imports
// nothing, so node can test it.
//
// It NEVER THROWS. Every outcome is a value:
//   {ok: true}                          only a 200 whose body is exactly {ok: true}
//   {ok: false, reason, status: 422}    the server's refusal ('malformed' or 'not-installed')
//   {ok: false, reason: 'transport', status}  anything else; a rejected fetch has status null

/**
 * @param {typeof fetch} fetchImpl
 * @param {{url: string, csrfToken: string}} target
 * @param {{path: string, values: Record<string, string>, authorTheming: boolean}} theme
 * @returns {Promise<{ok: true} | {ok: false, reason: string, status: number | null}>}
 */
export async function saveTheme(fetchImpl, target, { path, values, authorTheming }) {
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
      body: JSON.stringify({ path, values, authorTheming }),
    });
  } catch {
    return transport(null);
  }

  const status = typeof response?.status === 'number' ? response.status : null;
  if (status !== 200 && status !== 422) return transport(status);

  let body;
  try {
    body = await response.json();
  } catch {
    return transport(status);
  }
  const plain = body !== null && typeof body === 'object' && !Array.isArray(body);
  const keys = plain ? Object.keys(body).sort().join() : '';

  if (status === 200 && keys === 'ok' && body.ok === true) return { ok: true };
  if (status === 422 && keys === 'ok,reason' && body.ok === false && typeof body.reason === 'string') {
    return { ok: false, reason: body.reason, status };
  }
  return transport(status);
}

function transport(status) {
  return { ok: false, reason: 'transport', status };
}
