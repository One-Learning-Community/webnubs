# Grout Interactive Content Protocol

**Version:** `0.10.0-draft`
**Status:** **Draft**

An open protocol for interactive learning content: a custom-element contract that
any developer can implement in any toolchain, a content envelope that is inert
JSON, and a conformance suite that decides whether an implementation actually
honours either.

## Status of this document

This specification is a **Draft**. Breaking changes are allowed and expected at
every 0.x release. Nothing in a 0.x version is frozen, and no implementation
should treat a 0.x requirement as durable.

**1.0 is declared only at contract freeze** — the point at which the element
contract, the content envelope, and the module topology stop changing in
backward-incompatible ways. A conformance claim is meaningful only against
version 1.0 or later; a claim made against a 0.x version records that an
implementation matched a draft on a particular day and nothing more.

## Licence

The specification — everything in this package, `@webnubs/grout-spec`, and in
the `spec/` directory it is published from — is licensed **Creative Commons
Attribution 4.0 International (CC BY 4.0)**. See [`LICENSE`](./LICENSE).

The reference implementation and the conformance suite (`@webnubs/conformance`)
are separate packages licensed **Apache-2.0**. The two licences are deliberately different: the specification is a
document meant to be copied and re-published, and the code carries a patent
grant.

## How to read this specification

Normative requirements are written as identified requirement blocks. Every
requirement carries a permanent identifier of the form `SECTION-NNN` — for
example `LIFECYCLE-003` — and that identifier is the join key between this
prose, the generated `requirements.json`, and the assertion in the conformance
suite that tests it.

Text that is not inside a requirement block — rationale, examples, diagrams,
and section introductions like this one — is **non-normative**. That is not a
convention of good faith; it is a structural property. The extractor that
produces `requirements.json` reads only the blockquote that immediately follows
a requirement heading, so nothing else can become part of a requirement.

Read [`protocol/00-conformance.md`](./protocol/00-conformance.md) first. It
defines what conformance means, fixes the requirement-block markup that every
other document copies, and states the identifier scheme.

## If you are writing a widget

The whole specification is long, and most of it binds hosts. A widget author can
start narrower:

1. Filter `requirements.json` to entries whose `target` is `widget` and whose
   `normative` is `true`. That list is the whole of what a widget is graded on.
2. Read `01-element-contract.md`, `04-standalone.md`, `10-host-channel.md`
   (§3.1 gives every call's arguments and result), `06-state.md` and
   `05-telemetry.md` in full, and `03-module-topology.md` for the module's exports.
3. Run the conformance suite, `@webnubs/conformance`, against your built module.

## Versions

The text's revision is the one in each document's header, `0.10.0-draft` at
present. It is the value a host announces during discovery (CHANNEL-003) and the
value a widget compares against (CHANNEL-004). The npm package version is a
separate number: every package in this project is `0.0.0` until the package
scope is published, and the package version says nothing about which revision of
the text it carries.

## Questions from implementers

`questions/` holds the questions a cold implementer asked while building a widget
from this package alone, each with how it was settled: the text fixed, the place
it was already answered, or an open design question. Read it if something here
seems unsaid; someone may have asked already.

## Generated artefacts

| File | Produced from | Notes |
|---|---|---|
| `requirements.json` | every `protocol/*.md` | Committed, so a requirement-text change appears in a diff and gets reviewed. Regenerated and byte-compared in CI — the JSON cannot be hand-edited and cannot go stale. |
| `requirements.schema.json` | hand-written | JSON Schema 2020-12 describing `requirements.json`. |

The two files below live in the source repository and are not in the published
package. They record how the project itself covers each requirement, which is
the project's business rather than an implementer's.

| File | Produced from | Notes |
|---|---|---|
| `coverage.json` | hand-written | The published half of the `CONFORM-005` coverage claim: every normative requirement covered by something other than a conformance-suite assertion that reports against its identifier, each with a typed reason and a citation. Hand-authored and reviewed, unlike its generated neighbour — an entry is a statement this project is making. Checked in CI by `gate:coverage`, which fails when a normative requirement resolves to neither an assertion nor an entry, and when the `notYetAssertedCeiling` ratchet is exceeded. |
| `coverage.schema.json` | hand-written | JSON Schema 2020-12 describing `coverage.json`, including what each `reason` means and why the set closes at three. Read it before adding an entry: it is where this register's own header lives, because the register instance carries no prose of its own. |

## Document index

The specification is one Markdown file per major section. Each document owns one
or more requirement-identifier section prefixes, and no prefix is used by more
than one document.

| # | Document | Requirement ID prefixes | Covers |
|---|---|---|---|
| 00 | [`protocol/00-conformance.md`](./protocol/00-conformance.md) | `CONFORM` | Conformance targets, RFC 2119 keywords, the identifier scheme, the requirement-block markup |
| 01 | [`protocol/01-element-contract.md`](./protocol/01-element-contract.md) | `LIFECYCLE`, `FOCUS` | The custom-element contract: lifecycle, properties, events, and `focus()` |
| 02 | [`protocol/02-content-envelope.md`](./protocol/02-content-envelope.md) | `ENVELOPE` | The inert-JSON content envelope, schema versioning, and required capabilities |
| 03 | [`protocol/03-module-topology.md`](./protocol/03-module-topology.md) | `MODULE`, `INTEGRITY` | Module shape, registration ownership, pinned URLs, and integrity verification |
| 04 | [`protocol/04-standalone.md`](./protocol/04-standalone.md) | `STANDALONE` | Standalone mode, the registration sidecar, and the no-op default host |
| 05 | [`protocol/05-telemetry.md`](./protocol/05-telemetry.md) | `TELEMETRY` | The neutral event vocabulary and normalised scoring |
| 06 | [`protocol/06-state.md`](./protocol/06-state.md) | `STATE` | State keys, the size budget, and fail-loud serialisation |
| 07 | [`protocol/07-accessibility.md`](./protocol/07-accessibility.md) | `A11Y` | Shadow-boundary accessibility patterns and the WCAG 2.1 AA gate |
| 08 | [`protocol/08-rich-text.md`](./protocol/08-rich-text.md) | `TEXT`, `MATH` | The Markdown subset, the closed AST, and math rendering |
| 09 | [`protocol/09-container.md`](./protocol/09-container.md) | `CONTAINER` | Containers as widgets: named slots, child instantiation, aggregation policy |
| 10 | [`protocol/10-host-channel.md`](./protocol/10-host-channel.md) | `CHANNEL` | The discovery handshake, capability declaration and enforcement, cancellation and deadlines, and transport independence |
| 11 | [`protocol/11-form-schema.md`](./protocol/11-form-schema.md) | `FORM` | The widget-published form schema: the 2020-12 document, the `x-grout` presentation vocabulary, declarative field constraints, and field-level i18n |
| 12 | [`protocol/12-authoring-channel.md`](./protocol/12-authoring-channel.md) | `AUTHORING` | Custom fields in an authoring tool: element provenance, the synchronous value contract, chrome across the shadow boundary, and the closed authoring service set |
| 13 | [`protocol/13-migrations.md`](./protocol/13-migrations.md) | `MIGRATE` | Migration records, chain resolution, the total runner, and the publish gate |

### A note on the `INTEGRITY` prefix

Module distribution and integrity requirements live in
`03-module-topology.md` under the `INTEGRITY` prefix rather than `DIST`. `DIST`
is already in use as a requirement prefix in this project's own roadmap, which
tracks what the project must build; the prefixes in this table identify what an
implementation must do. Keeping them disjoint means an identifier is never
ambiguous about which document it belongs to.

### A note on the `CHANNEL` prefix

The host services channel is specified under `CHANNEL` rather than `CHAN` for
the same reason. `CHAN-01` through `CHAN-04` are this project's own roadmap
requirement identifiers for the work of building the channel; `CHANNEL-001`
onward are what an implementation of the channel must do. The two are read by
different people for different purposes, and a shared prefix would make an
identifier in a conformance report indistinguishable from an identifier in a
project plan.

---

*The index is the authoritative list of section prefixes; adding a prefix means
adding a row.*
