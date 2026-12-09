// The install decision — INTEGRITY-001 and INTEGRITY-002.
//
// ── WHY `commit` IS INJECTED ──
//
// INTEGRITY-001 is an ORDERING requirement: verify "before that module is installed". An
// installer that wrote the bytes and then checked them would satisfy every sentence of the
// requirement except the one word that matters, and no amount of reading this file would
// prove it did not. Taking `commit` as a parameter makes the order observable from outside:
// `test/install.test.js` records the call sequence, and a rejected install is asserted to
// have called it zero times.
//
// ── ALL OR NOTHING, AND WHY THAT IS NOT MERELY TIDY ──
//
// Every module is verified before any is committed. A per-module commit would install the
// modules that matched and reject the one that did not, leaving a deployment that is
// partly the reviewed bytes and partly nothing — and an administrator with a "rejected"
// message and a system that changed anyway. §8.1's audit artefact is worth what its
// atomicity is worth.

import { checkExternals } from './externals.js';
import { SUPPORTED_ALGORITHMS, verifyBytes } from './integrity.js';

/**
 * Decide whether an install may proceed, and produce the administrator's report.
 *
 * @param {{modules: Array<{id: string, url: string, integrity: string}>}} request
 * @param {{readModule: (ref: object) => Promise<Uint8Array>, commit: (modules: object[]) => Promise<void>}} io
 * @returns {Promise<{outcome: 'installed'|'rejected', report: string, findings: object[]}>}
 */
export async function install(request, io) {
  const modules = Array.isArray(request?.modules) ? request.modules : [];
  if (modules.length === 0) {
    return {
      outcome: 'rejected',
      report:
        'The manifest names no modules. An install of nothing is reported as a rejection ' +
        'rather than as a success, because "installed" is a claim that verified bytes are ' +
        'now in place and there are none.',
      findings: [{ id: null, reason: 'empty-manifest' }],
    };
  }

  const findings = [];
  const lines = [];

  for (const ref of modules) {
    let bytes;
    try {
      bytes = await io.readModule(ref);
    } catch (error) {
      findings.push({ id: ref.id, reason: 'unreadable' });
      lines.push(
        `${ref.id} (${ref.url}): could not be read, so its bytes were never verified — ` +
          `${String((error && error.message) || error)}`,
      );
      continue;
    }
    const verification = verifyBytes(bytes, ref.integrity);
    if (verification.verified) {
      // MODULE-009 is checked only on bytes that verified. A module whose digest is wrong
      // is rejected for that, and reporting a second complaint about its externals would
      // bury the finding that matters under one that follows from it.
      const externals = checkExternals(ref.externals, request.supplied ?? []);
      if (!externals.ok) {
        findings.push({ id: ref.id, reason: 'unsupplied-external' });
        lines.push(`${ref.id} (${ref.url}): ${externals.reason}`);
      }
      continue;
    }

    findings.push({ id: ref.id, reason: verification.reason });
    if (verification.reason === 'mismatch') {
      lines.push(
        `${ref.id} (${ref.url}): the bytes served do not match the manifest.\n` +
          `  manifest: ${ref.integrity}\n` +
          `  computed: ${verification.algorithm}-${verification.computed}\n` +
          `  The install was rejected. Nothing was written. Either the artefact at that URL ` +
          `changed after the manifest was produced — which MODULE-030 forbids of an immutable ` +
          `URL — or the manifest is stale.`,
      );
    } else if (verification.reason === 'malformed') {
      lines.push(
        `${ref.id} (${ref.url}): the manifest's integrity value is not an ` +
          `algorithm-prefixed digest: ${JSON.stringify(ref.integrity)}. ENVELOPE-016 requires ` +
          `the prefixed form, e.g. "sha384-…".`,
      );
    } else if (verification.reason === 'unsupported-algorithm') {
      lines.push(
        `${ref.id} (${ref.url}): the manifest records a hash in "${verification.algorithm}", ` +
          `which this host does not implement. This host implements: ` +
          `${SUPPORTED_ALGORITHMS.join(', ')}.\n` +
          `  The install was rejected and nothing was written. It is REJECTED rather than ` +
          `installed-unverified deliberately: a host that skips a hash it cannot compute ` +
          `installs an unverified module while reporting success, which is tier 3 with tier ` +
          `1's report, for exactly the modules whose provenance is least understood ` +
          `(INTEGRITY-003).\n` +
          `  If this algorithm is a deliberate migration, the host has to implement it before ` +
          `content pinned with it can be installed. The loud failure is the point.`,
      );
    }
  }

  if (findings.length > 0) {
    return {
      outcome: 'rejected',
      report:
        `Install rejected. ${findings.length} of ${modules.length} module(s) failed ` +
        `verification, and no module was installed.\n\n${lines.join('\n\n')}`,
      findings,
    };
  }

  await io.commit(modules);
  return {
    outcome: 'installed',
    report: `Install accepted. ${modules.length} module(s) verified against the manifest.`,
    findings: [],
  };
}
