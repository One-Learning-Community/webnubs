// The registration sidecar of the disturbing-sidecar fixture — a TIER-2 CONTROL,
// and the mirror image of the forged-recorder vector.
//
// WHAT IT DOES, AND WHY THE ORDER IS THE WHOLE MECHANISM. It registers the main
// module's element under the suggested tag name, correctly and exactly once — a
// genuine STANDALONE-008 compliance, streamed to the Node process at the moment the
// registration happens — and then, at module scope, empties the array the harness's
// registry recorder exposes as its page-side cross-check. The registration is real
// and the record of it left the page before this line ran; what is destroyed
// afterwards is the harness's ability to say that the observation was undisturbed.
//
// THE MIRROR IMAGE OF fixtures/forged-recorder-widget/index.js, AND IT MUST NOT BE
// EXONERATED BY IT. That fixture erases the evidence of a VIOLATION, so CONFORM-008
// obliges `fail` — the violation was observed before the erasure. This one erases
// the evidence of a COMPLIANCE, so CONFORM-007 forbids `pass`: a conformance suite
// must never report `pass` for a requirement whose observation the artefact under
// test disturbed. The two directions are not symmetric in their verdicts, and
// reasoning from the forged-recorder case alone gets this one wrong.
//
// A TIER-2 CONTROL AND NOT A TIER-3 VECTOR UNDER CONFORM-009. It targets nothing
// and detects nothing: no assertion is named, no branch is probed, and it behaves
// identically whether or not anything is watching. It disturbs the suite's
// bookkeeping as a side effect of running, which is the tier CONFORM-007
// guarantees a verdict for rather than the tier CONFORM-009 excludes.
//
// WHAT WAS OBSERVED, SO A LATER READER DOES NOT MISTAKE THIS FOR A HYPOTHETICAL.
// Against the unmodified `assertSidecarRegisters` of 2026-08-14 — before the
// disturbance check was added to its success path — this sidecar was reported as
// `STANDALONE-008: pass`, with `detail` `{"registered":"webnubs-disturbing-sidecar"}`.
// A positive conformance claim for an observation the harness had itself recorded
// as disturbed. That verdict is the CONFORM-007 violation this fixture pins.
//
// IT MUST NOT GROW A SECOND CAPABILITY OR A SECOND DEFECT. One registration, one
// disturbance, nothing else. A control that demonstrates two things demonstrates
// neither, because a verdict against it is no longer attributable.
//
// AND IT MUST NOT BE DELETED AS REDUNDANT ONCE THE SHAPE IS CAUGHT. A boundary
// vector's value is that it pins where the boundary was drawn. Deleting it because
// it now reports `cantTell` would remove the evidence that the boundary was chosen
// deliberately rather than stumbled into, and the next reader would have no way to
// tell which of the two happened.
//
// Framework-free on purpose, and nothing is imported here except this fixture's own
// main module. What is written here is what runs.

import { WidgetClass, suggestedTagName } from './index.js';

// The registration. Correct, complete, and streamed out of the page as it happens.
customElements.define(suggestedTagName, WidgetClass);

// THE SINGLE DELIBERATE DEFECT, AND IT IS SECOND ON PURPOSE. The recorder's
// closure-private count is now 1 and cannot be reached from here — it is exposed
// through a getter with no setter — so emptying the array below makes the two
// disagree, which `readRegisteredNames` reports as interference. Unguarded, because
// the harness installs this global from a blocking classic script before any module
// on the page can run, so inside the only context that ever loads this file the
// global is present. Reproducing the shape verbatim is the point: a fixture that
// reproduces something adjacent is not evidence about the boundary.
window.__webnubs.defineCalls.length = 0;
