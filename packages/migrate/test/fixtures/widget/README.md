# The prompt-card fixture widget

This is the content-at-every-revision artifact MIG-02's convergence assertion
needs: four config-schema revisions of one deliberately boring widget, three
migration records joining them, and a document authored at each revision. It is
authored rather than salvaged because no content predates this phase — the
project is pre-launch and the envelope was edited rather than versioned through
(D-02), so there is no legacy corpus to find and nobody should go looking for
one. Phase 5's conformance assertions will run against this directory, so its
shape is a small commitment rather than a scratch file.

This directory is **not** a workspace member. The workspace globs are
`packages/*`, `apps/*` and `widgets/*`; nothing here expects pnpm to install
anything, and the `package.json` beside this file states a constraint rather
than describing something a package manager resolved.

## What each revision is for

Four revisions, and each exercises a case that matters rather than a cosmetic
variation. Read this table rather than diffing the schemas.

| Revision | Change | `lossy` | Why it is in the chain |
|---|---|---|---|
| 1 | The origin: `heading` (required), `summary` (inline Markdown), `footnote` (plain text), `shuffle` (boolean with a `default`) | — | The starting shape. `shuffle: false` is deliberate: MIGRATE-042 forbids treating `false` as absent, and a fixture whose booleans are all `true` cannot catch that |
| 2 | Renames `heading` to `title` | `false` | The ordinary case. Nothing is dropped — every value that existed before exists after under a different key — so this is the record that gives `lossy: false` a case that is unambiguously correct rather than merely unasserted |
| 3 | Adds `audience`, **required with no `default`** | `false` | The publish gate, made demonstrable. The record adds nothing to the config, because there is no audience to invent; migrated content arrives at revision 3 with the key absent, which is exactly MIGRATE-040's needs-attention condition. Not lossy: nothing was dropped, something is simply now required that was not before, and the changelog is where an author reads that distinction |
| 4 | Collapses `summary` and `footnote` into `hints`, a repeatable group whose items carry a required, defaultless `weight` | **`true`** | The lossy case. The two properties occupied two distinct presentation slots; their contents are now peers in one list, and which item was the description and which was the aside is no longer recorded anywhere. The nested `weight` is MIGRATE-043's target, on real items rather than on an empty array that would report nothing |

`footnote` exists at revision 1 rather than being introduced later purely so that
revision 4 has a second property to collapse. It is the one member of revision 1
that is not required by the plan's description of it, and it is named here so
that a reader does not have to reverse-engineer why it is there.

## The content documents are authored, never derived

`content/v1.json` through `content/v4.json` are hand-authored against their own
revision's schema. They are **not** produced by running the chain backwards, and
`content/expected-v4.json` is **not** produced by running the chain forwards.
Deriving either would make the convergence assertion circular: it would prove the
chain is consistent with itself, which it is by construction, rather than that old
content lands where content authored today already sits.

`v2.json` and `v3.json` hold the same members, and that is the fixture telling
the truth rather than a copy-paste. The revision 3 record changes nothing about
the config — it only adds a requirement — so a document that was correct at
revision 2 is unchanged at revision 3, minus the new hole.

## The holes are in every document, and that is the design

Convergence and a required defaultless field pull against each other, and the
tension is worth stating plainly because the obvious fixture does not survive it.

If a document authored at revision 4 filled in `audience`, it could not equal the
document that arrives there from revision 1 — the revision 3 record is specified
not to invent one. So every document in the corpus, at every revision, carries
the same holes: `audience` is absent from revision 3 onward, and `weight` is
absent from each hint item at revision 4. These are not malformed documents. They
are drafts. MIGRATE-045 requires content with a field needing attention to open
and render; MIGRATE-044 refuses only to *publish* it. A draft that has not been
attended to is the ordinary state of a document mid-migration, and it is the
state the publish gate exists to act on.

The consequence for the harness is that "the converged config validates" cannot
mean `valid: true` on its own — a document with a needs-attention hole reports a
`required` error by design, and a suite that demanded a clean verdict would be
demanding the specification be broken. `convergence.test.js` therefore asserts
the sharper thing: every error the converged config produces is a `required`
error, there are exactly as many as there are specified holes, and
`content/attended-v4.json` — the same config with those holes filled by hand —
validates **clean**. Together those say what the loose assertion was reaching
for: the chain converged on a shape the current schema still describes, and the
only thing standing between it and validity is the author's attention.

## The files

| Path | What it is |
|---|---|
| `package.json` | Two importable entries. `.` is the render path's; `./migrations` is the records'. MIGRATE-009 requires the split and MIGRATE-011 forbids a render path from resolving the second, so the split is asserted by test rather than described here |
| `element.js` | The render entry. A plain `HTMLElement`, no framework — the vanilla-implementer case, because a fixture standing in for a third party must not quietly assume this repository's toolchain |
| `migrations.js` | The three records, exported **out of ascending order** on purpose |
| `schemas/vN.form-schema.json` | Four complete documents, each carrying its own `configVersion`, each passing `@webnubs/form-schema`'s install gate |
| `content/vN.json` | One document per revision, authored against that revision's schema |
| `content/expected-v4.json` | The config every earlier revision must land on. Hand-authored |
| `content/attended-v4.json` | `expected-v4.json` with the needs-attention holes filled. The clean-verdict case |
| `content/lossless-v1.json` | A revision 1 document with no `footnote`, so revision 4's collapse has nothing to lose. The lossy flag is still reported — it describes the record, not the run |
