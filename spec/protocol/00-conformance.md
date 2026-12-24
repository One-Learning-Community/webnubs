# 00 — Conformance

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `CONFORM`

This document defines what it means to conform to this specification, fixes the
markup every normative requirement is written in, and states the identifier
scheme those requirements carry. Every other document under `spec/protocol/`
copies the conventions defined here.

## 1. Scope

This specification describes a contract between two kinds of software. It does
not describe a product, a framework, or an implementation strategy, and it names
no particular toolchain. An implementation written with no knowledge of the
reference implementation, in any language that compiles to a browser module, can
satisfy every requirement in this specification.

Conformance is therefore always conformance *of a specific artefact*, *as a
specific target*, *against a specific version of this specification*. A claim
missing any of those three is not a conformance claim.

## 2. Conformance targets

This specification distinguishes exactly two conformance targets. A requirement
always applies to one of them, and every requirement block states which.

### 2.1 Conformant widget

A **widget** is a distributed module that provides an interactive content
element. A widget is conformant if it satisfies every normative requirement of
this specification that applies to the widget target.

A widget is not required to use any particular element base class. Implementing
the contract on a plain `HTMLElement` is as conformant as implementing it on a
library base class, and the conformance suite cannot tell the difference. Any
requirement whose satisfaction depends on a specific framework is a defect in
this specification.

### 2.2 Conformant host

A **host** is the software that loads widget modules, supplies them with
content, and provides host services. A host is conformant if it satisfies every
normative requirement of this specification that applies to the host target.

The reference viewer is a host. So is a page that loads a widget's registration
sidecar and provides nothing else, because the specification requires a
no-op default host to exist in exactly that situation.

## 3. Requirement keywords

The key words **MUST**, **MUST NOT**, **SHALL**, **SHALL NOT**, **SHOULD**,
**SHOULD NOT**, **REQUIRED**, **RECOMMENDED**, **MAY**, and **OPTIONAL** in this
specification are to be interpreted as described in RFC 2119 and RFC 8174. These
ten keywords are the complete recognised set; no other word carries requirement
force anywhere in this specification.

A keyword carries requirement force **only** when it appears in bold inside a
requirement blockquote. The same word appearing in rationale, in a section
introduction, or unbolded is ordinary English prose with no normative weight.

For the purposes of a pass or fail conformance result:

- **MAY** and **OPTIONAL** requirements are **non-normative**. An implementation
  that does not exercise them is not thereby non-conformant. They exist to state
  that a behaviour is permitted — which matters, because in a specification
  whose whole subject is a contract, silence is not permission.
- Every other keyword is **normative**. Failing one is failing conformance.

This distinction is mechanical: the generated `requirements.json` carries a
`normative` boolean that is false for exactly `MAY` and `OPTIONAL` and true for
the other eight.

## 4. Requirement identifiers

### 4.1 Format

A requirement identifier is a **section prefix**, a hyphen, and **exactly three
digits**:

- The section prefix is uppercase, begins with a letter, and contains only
  letters and digits — `CONFORM`, `LIFECYCLE`, `A11Y`, `MODULE`.
- The digits are sequential within that section prefix, starting at `001`.
- Identifiers are **appended, never inserted**. A new requirement takes the next
  unused number in its section, regardless of where in the document it is
  written.
- An identifier is **never reused and never renumbered**. Once published, the
  string `STATE-007` means one thing for the life of the specification.

The full list of section prefixes and the document that owns each is the index
table in [`../README.md`](../README.md). A prefix belongs to exactly one
document.

### 4.2 Withdrawing a requirement

A requirement that no longer applies is **deprecated**, not deleted. Its
identifier is recorded in [`../deprecated.json`](../deprecated.json) and is
never issued again. This is what allows an old conformance report citing that
identifier to remain interpretable: the identifier resolves to a withdrawn
requirement rather than to a different requirement that silently took its
number.

The deprecation record is a separate file rather than a field of
`requirements.json` because `requirements.json` is generated from this prose and
is regenerated on every build — a withdrawn requirement is, by definition, no
longer in the prose, so it has nowhere in the generated file to live. The
stability gate reads both.

### 4.3 Why not hierarchical numbering (non-normative)

The requirement-block *markup* in this specification is taken from prior art —
notably the OpenFeature specification, which pairs an identified heading with a
blockquote containing a bolded RFC 2119 keyword. Its *numbering scheme* is
deliberately rejected.

Hierarchical numbering — `1.1.2.1`, `1.1.2.2`, and so on — encodes a
requirement's position in the document outline into its identifier. Inserting a
requirement between two existing ones therefore renumbers everything after it.
For a specification whose identifiers are the join key between the prose, the
machine-readable requirements data, and every conformance assertion and
third-party implementation report, renumbering is not a cosmetic churn: it
silently changes what an already-published conformance claim asserts.

Section-scoped sequential identifiers cost a reader the ability to infer
document position from an identifier. That is the entire price, and it is worth
paying. **This note exists so that a future contributor comparing this
specification against its prior art does not "fix" the numbering toward the
familiar scheme.** Changing it would break every conformance claim ever made.

## 5. Requirement block structure

### 5.1 Rules

A requirement block is written as:

1. A **level-4 heading** whose entire text is the requirement identifier and
   nothing else — no title, no trailing punctuation, no keyword. The heading is
   always level 4 regardless of how deeply nested the containing section is;
   the level is part of the machine contract, not a document-outline choice.
2. **Exactly one blockquote, immediately following that heading.** No paragraph,
   list, or code block may sit between them. The blockquote is the requirement.
3. **Exactly one bolded RFC 2119 keyword inside that blockquote**, from the ten
   listed in §3.
4. Rationale, examples, diagrams, and any other explanation placed **outside**
   the blockquote, after it. This text is non-normative by construction: the
   extractor reads only the blockquote, so nothing outside it can reach
   `requirements.json`.
5. A conditional sub-requirement written as a **level-5 heading** of the form
   `IDENTIFIER.N`, followed by its own blockquote under the same rules.
6. **A conformance target paragraph**, immediately after the blockquote, naming
   the target the requirement applies to. `CONFORM-010` states this
   normatively.

These rules are enforced by the extractor, not merely documented. A requirement
heading with no immediately-following blockquote is a build error naming the
file and the identifier. A blockquote with no bolded RFC 2119 keyword is a build
error naming the file and the identifier. A requirement block that states no
conformance target is a build error naming the file and the identifier. None is
skipped, and none is warned about.

The extractor parses the Markdown into a syntax tree and walks it, rather than
matching lines. That is not a stylistic preference. This very document contains
a well-formed requirement block inside a fenced code block — see §5.2 — and a
line-matching extractor would extract it as a real requirement.

#### CONFORM-010

> A requirement block **MUST** state the conformance target it applies to, as a
> paragraph immediately following the requirement blockquote whose bolded label
> is `Target:` and whose value is exactly one of `widget`, `host`, or
> `specification`.

**Target:** specification

Rationale (non-normative): §2 already says that every requirement block states
which target it applies to, and until this requirement existed that sentence was
not checkable. The target was recoverable only from the grammatical subject
inside the blockquote — across nearly two hundred distinct sentence openers,
several dozen of which name no party at all — so a reader could infer it and a
program could not, and nothing reported a block that had quietly stopped saying.
A machine-read label turns §2's claim into a structural obligation the extractor
enforces on every build, in the same way this section's other rules are enforced
rather than described.

The value set closes at three because §2 fixes exactly two conformance targets
and §7.2 records the third disposition, for requirements that bind neither —
this specification itself, the parties that make claims against it, and
conformance suite implementations. A requirement of that kind is verified by
review rather than by the suite, which is the disposition `CONFORM-005`'s own
rationale already takes for itself. A fourth value would be a fourth kind of
obligation, and introducing one is a specification change rather than an
authoring choice.

The paragraph sits outside the blockquote, and that placement is load-bearing
rather than cosmetic. `CONFORM-004` makes the blockquote the whole of the
requirement and nothing else normative; a target line written inside it would
become part of the normative text of every requirement in this specification,
which is the converse of the guarantee `CONFORM-004` exists to make. Outside the
blockquote it is build metadata about a requirement, not a clause of one.

### 5.2 Worked example

The example below uses the section prefix `EXAMPLE`, which is reserved for
illustration and is not owned by any document in the index. If `EXAMPLE-001`
ever appears in the generated requirements data, the extractor has regressed
into matching text inside code blocks, and the reserved prefix is what makes
that failure obvious rather than subtle.

```markdown
#### EXAMPLE-001

> A widget module **MUST NOT** call `customElements.define()` at any point
> during its evaluation, nor register any element in the global
> `CustomElementRegistry` as a side effect of being imported.

Rationale (non-normative): a widget module that self-registers makes it
impossible for two pinned versions of the same widget to coexist on one page,
because `customElements.define()` throws `NotSupportedError` when the registry
already holds an entry with the same name — or the same constructor.

##### EXAMPLE-001.1 — Conditional

> If a widget distribution provides a standalone registration sidecar, that
> sidecar **MAY** call `customElements.define()` with the widget's suggested
> tag name.
```

Note where the rationale sits. It explains the requirement and is the more
useful text for a reader, and it is entirely absent from the extracted record.
That is the point: a conformance test author implements the blockquote, and
cannot accidentally implement the explanation.

The block above extracts to a record of this shape:

```json
{
  "id": "EXAMPLE-001",
  "section": "EXAMPLE",
  "ordinal": 1,
  "keyword": "MUST NOT",
  "normative": true,
  "text": "A widget module MUST NOT call customElements.define() at any point during its evaluation, nor register any element in the global CustomElementRegistry as a side effect of being imported.",
  "source": { "file": "spec/protocol/03-module-topology.md", "line": 142 }
}
```

## 6. Normative requirements

#### CONFORM-001

> A conformant implementation **MUST** satisfy every normative requirement that
> this specification defines for the conformance target it claims, at the
> specification version it claims against.

**Target:** specification

Rationale (non-normative): conformance is not partial and not graded. A
conformance report may record individual outcomes per requirement identifier —
and the conformance suite does — but "conformant" as a claim about an artefact
means every normative requirement for that target passed.

#### CONFORM-002

> An implementation claiming conformance **MUST** state the version of this
> specification it claims against, and the conformance target it claims as.

**Target:** specification

Rationale (non-normative): the requirement set is not stable across versions,
and the two targets have disjoint requirement sets. "Conformant" without both
identifies nothing. Per the status section of the index, a claim against a 0.x
version records only that an implementation matched a draft.

#### CONFORM-003

> A requirement identifier, once published in a released version of this
> specification, **MUST NOT** be reused for a different requirement, renumbered,
> or removed without being recorded as deprecated.

**Target:** specification

Rationale (non-normative): the identifier is the join key between this prose,
`requirements.json`, every conformance assertion, and every third-party
implementation report. Reusing one silently changes the meaning of a report
somebody already published. This requirement is mechanically enforced: the
identifier format is validated at extraction time, uniqueness is asserted across
the whole specification, and the stability gate diffs the generated requirements
against the previous release tag and fails on an identifier that has
disappeared without a deprecation record.

#### CONFORM-004

> Text that is not contained in the blockquote immediately following a
> requirement heading **MUST NOT** be treated as normative, regardless of
> whether it contains a keyword listed in §3.

**Target:** specification

Rationale (non-normative): this is the requirement that makes rationale safe to
write. Explanatory prose is the most valuable part of a specification for a
reader and the most dangerous part for an implementer, because it describes
motivation rather than obligation. Separating them structurally — rather than by
asking authors to be careful — means the machine-readable requirements data
cannot contain rationale even if an author is careless.

#### CONFORM-005

> A normative requirement published in this specification **MUST** be covered by
> either an assertion in the conformance suite that reports against its
> identifier, or a citation to a platform behaviour that has been verified.

**Target:** specification

Rationale (non-normative): a requirement describing a mechanism nobody has
executed is a claim, not a specification. Unimplemented specification text is
reliably wrong, and it is wrong in the worst way — confidently, in normative
language, in a document third parties implement against. This requirement is the
one that keeps the specification honest about the difference between what has
been demonstrated and what has been imagined. It applies to this specification
itself, not to implementations of it, and it is verified by review rather than
by the suite.

## 7. What a conformance result claims

The requirements in §6 say what conformance *is*. This section says what a
conformance *result* — the machine-readable output of a run of a conformance
suite — asserts about the artefact it names, and, just as load-bearing, what it
does not assert.

A conformance result is a **bounded attestation**: the artefact named exhibited
conformant behaviour under the probes the suite performed, at a moment in time,
against a stated version of this specification. It is one input to a deliberate
human install decision. It is not a tamper-proof credential, it is not a
statement about behaviour nothing probed, and it is not a claim that the artefact
is incapable of behaving otherwise.

Writing that sentence down is the point of this section. Left unwritten, the
implied standard is "the verdict resists a motivated adversary" — a standard no
black-box suite over Turing-complete code can meet, and which therefore generates
a new evasion variant forever. Bounding the claim is what makes the suite's
obligations finite, checkable, and worth checking.

### 7.1 Three tiers (non-normative)

| Tier | The artefact's behaviour | The obligation |
|---|---|---|
| 1 | Buggy or hostile code throws anything, from any point the suite reaches | **Guaranteed** (CONFORM-006). Every artefact gets a graded, machine-readable result. A run never ends ungraded. |
| 2 | Code disturbs the suite's bookkeeping without targeting it | **Guaranteed** (CONFORM-007, CONFORM-008). A disturbed observation is never `pass` — `fail` where a violation was observed, `cantTell` otherwise. |
| 3 | Code surgically targets the suite's own mechanism, or detects that it is under test | **Excluded** (CONFORM-009), normatively and in writing. |

The third tier is excluded rather than merely unimplemented, and the difference
is the whole reason this section exists. A conformance suite observes an artefact
by running it. An artefact that can detect it is being observed can behave
conformantly while observed and non-conformantly otherwise, and no amount of
additional probing closes that gap — the detection and the behaviour are both
written in the same Turing-complete language the suite is asking questions about.
This is a defeat device, and it is an epistemic limit rather than a defect
backlog.

The comparable precedents say the same thing plainly. Web-platform-tests results
are self-attested by the browser under test: the browser reports its own
outcomes, and nothing in the harness prevents a browser from reporting outcomes
it did not earn. An axe-core scan can be satisfied by a page built to satisfy
axe-core rather than to be accessible, which is why axe-core's own documentation
describes automated coverage as a fraction of the accessibility question rather
than as the answer. Neither project treats that as a defect to close, because
neither can close it.

**This subsection exists so that a future contributor does not propose to "fix"
the tier-3 exclusion.** A patch that catches one targeted evasion is worth
having, and the two vectors this project reproduced on 2026-08-13 are kept as
annotated fixtures under `packages/conformance/fixtures/` for exactly that
reason. What is not worth having is a specification that promises to catch the
class, because no implementation could deliver on the promise and every
implementation would then be non-conformant.

### 7.2 The conformance target of these requirements (non-normative)

§2 fixes exactly two conformance targets, widget and host, and says every
requirement block states which one it applies to. The four requirements in §7.3
apply to neither. They bind conformance suite implementations and the
interpretation of conformance results, which is the same kind of requirement as
CONFORM-003, CONFORM-004 and CONFORM-005 — those bind this specification itself
and the parties that make claims against it, rather than either target. A
requirement of this kind is verified by review rather than by the suite, which is
the disposition CONFORM-005's own rationale already takes for itself.

### 7.3 Requirements

#### CONFORM-006

> A conformance suite implementation **MUST** produce a machine-readable result
> carrying an outcome for every requirement it evaluated, for every artefact it
> is run against, including an artefact whose code throws from any point the
> suite reaches.

**Target:** specification

Rationale (non-normative): one non-conformant artefact must not be able to deny
every unrelated requirement's verdict. A run that ends with no results file has
told its reader nothing about the artefact, and — worse — nothing about the
suite either, because a crash and a clean sheet are indistinguishable from
outside. This failure was reproduced against this project's own suite three
times on 2026-08-13, and the third reproduction was a thrown value whose own
message accessor threw. That is why the obligation is stated as a property of
the result rather than as a list of throw shapes to anticipate: enumerating
shapes is what produced three rounds of one-property-over variants. Coverage for
CONFORM-005's purposes is the suite's own regression controls under
`packages/conformance/tests/`.

#### CONFORM-007

> A conformance suite implementation **MUST NOT** report an outcome of `pass`
> for a requirement whose observation was disturbed by the artefact under test.

**Target:** specification

Rationale (non-normative): a suite that reports `pass` for what it could not see
gets greener as it gets less able to see. That is the failure this project
tracks as a known risk, and it is the failure that makes a conformance claim
worthless to the party relying on it, because the claim is strongest exactly
where the evidence is weakest.

The prohibition covers both directions of disturbance. An artefact that makes an
observation throw and an artefact that makes an observation return something
plausible are the same event as far as the reader of the result is concerned: in
both cases the suite reported a verdict it did not observe. Only the first is
noisy, so only the first tends to get fixed; naming both here is what stops the
quiet one from being treated as a lesser case. Coverage for CONFORM-005's
purposes is the suite's own regression controls under
`packages/conformance/tests/`.

#### CONFORM-008

> A conformance suite implementation **MUST** report a requirement whose
> observation was disturbed by the artefact under test as `fail` when a
> violation of that requirement was observed, and as `cantTell` when no
> violation was observed.

**Target:** specification

Rationale (non-normative): this is the sentence that makes CONFORM-007
actionable rather than merely prohibitive. "Not `pass`" leaves two outcomes on
the table, and choosing between them case by case is how a suite drifts. The
rule is the evidence: a violation that *was* observed is a `fail` no matter what
happened afterwards, and an observation that never happened is a `cantTell`.

This settles two questions this project carried as accepted tech debt.

- **One risk** asked whether an artefact that writes to the suite's own
  instrumentation global should be reported as a violation. The answer this
  requirement gives is no. No requirement of this specification forbids an
  artefact from writing to a suite's instrumentation, so reporting `fail` would
  key a verdict to a violation nobody observed. It is reported `cantTell`, and
  that is now normatively required rather than pragmatically chosen. The item is
  dispositioned as closed-by-specification.
- **Another risk** asked whether an artefact that throws from a lifecycle callback
  during mount should keep earning `cantTell`. The answer this requirement gives
  is yes, on the same ground: a mount failure is indistinguishable from a genuine
  load fault — a syntax error, a failed import, a duplicate-name registration —
  so no violation was observed, and `cantTell` is what this requirement demands.
  Dispositioned as closed-by-specification.

The second half of the requirement — `fail` when a violation *was* observed —
makes an already-gathered finding that is later discarded a normative failure
rather than a matter of taste. Review finding CR-03 is the instance:
`assertTwoPinnedVersionsCoexist` populates its `rendered` observations in full,
then discards them when its own separate final readback throws, so a violation
the suite had already seen never reaches the verdict. That is now a CONFORM-008
failure, and it is fixed in the conformance suite rather than by this specification change.

Review finding CR-04 — the mount block attributing widget-authored property
writes to the suite — resolves the other way. Its outcome is `cantTell` for a
requirement whose observation was disturbed with no violation observed, which is
exactly what this requirement demands. It is conformant, and therefore not a
defect to close. Coverage for CONFORM-005's purposes is the suite's own
regression controls under `packages/conformance/tests/`.

#### CONFORM-009

> A conformance result **MUST NOT** be interpreted as evidence that the artefact
> it names cannot behave non-conformantly outside the conditions the suite
> creates.

**Target:** specification

Rationale (non-normative): this is the requirement that bounds the claim, and it
is deliberately written as a prohibition on the *reader* of a result rather than
as an obligation on the suite. A suite cannot be obliged to detect what is
undetectable, so an obligation phrased that way would be unsatisfiable; what can
be fixed is what a result is taken to mean.

A suite implementation is consequently not required to detect code written to
target the suite's own mechanism. This project reproduced two such shapes on
2026-08-13, and they are the worked examples: rewriting the suite's own
bookkeeping after the fact, so that a registration the suite genuinely recorded
is gone by the time it is read back; and returning a purpose-built decoy from a
property the suite reads to derive a verdict, so that a genuinely closed shadow
root reads as an open one. Both are preserved as annotated boundary vectors
under `packages/conformance/fixtures/`, so that this exclusion stays visible as
a decision rather than decaying into an assumption.

The residual risk is carried elsewhere, and carried normatively. INTEGRITY-001
requires a host to verify each widget module's content hash against the manifest
before install, and INTEGRITY-002 requires it to reject a mismatch and report it
to the administrator. That, together with this project's requirement that widget
install is a deliberate and auditable administrator action, is where an artefact
that lies to a conformance suite is actually stopped: not by out-detecting it,
but by pinning exactly which bytes were reviewed and refusing anything else.

Deliberate evasion of a conformance claim is fraud rather than a defect. A
specification that promised to detect it would be promising something no
implementation could deliver, and every implementation would be non-conformant
against the promise. This requirement is verified by review, on the same footing
CONFORM-005 takes for itself.
