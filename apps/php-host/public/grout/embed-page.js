// grout-host's own content page in frame mode: grout-embed.js's first
// customer, configured from inert JSON exactly as a third party would configure it.

const config = JSON.parse(document.getElementById('grout-embed').textContent);
const status = document.getElementById('status');

try {
  // A bare specifier: this page's one-entry import map pins it, with integrity. Imported inside the
  // try, so a failed or mismatched grout-embed.js reports here instead of leaving "booting…".
  const { mountGroutFrame } = await import('grout-embed');
  const { persistence } = config;
  const mount = mountGroutFrame({
    container: document.getElementById('viewer'),
    frameUrl: config.frameUrl,
    title: config.title,
    hostOrigin: config.hostOrigin,
    token: persistence.token,
    endpoints: { stateUrl: persistence.stateUrl, eventsUrl: persistence.eventsUrl, incidentsUrl: persistence.incidentsUrl },
    contentInstanceId: config.contentInstanceId,
    // The refused token proves the learner to the refresh, even once the session has lapsed; a
    // third party's page would ask its own backend.
    onAuthExpired: async (rejected) => {
      const response = await fetch(persistence.tokenRefreshUrl, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': persistence.csrfToken },
        body: JSON.stringify({ contentInstanceId: config.contentInstanceId, token: rejected }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()).token;
    },
  });
  await mount.ready;
  status.textContent = 'framed';
  status.dataset.ok = 'true';
} catch (error) {
  status.textContent = `embed failed: ${error.message}`;
  status.dataset.ok = 'false';
  throw error;
}
