# @webnubs/studio-harness

A thin demonstration. It loads a widget bundle, renders that widget's editor from the
schema the bundle ships, round-trips the content document, and carries **one publish
control that refuses** when a required defaultless field is unset. It exists so that
MIG-03's re-publish gate is something a person can watch happen rather than something a
test file claims.

It is **not** a content library, it has **no persistence** — the content it opens is a
fixture on disk and publishing writes an envelope into memory and nowhere else — its
asset picker is a **stub** that cancels, and the platform-level "content needing
attention" view is a product surface that lives somewhere else entirely. All four are
out of scope by decision, and they are written down here so that
nobody grows this application into one of them by accident.

## The workspace already globs this directory

`pnpm-workspace.yaml` lists `apps/*`. This package is the first member of that glob, and
no workspace edit was needed to add it — do not add a redundant one. What it DOES need,
and what CI fails without, is an importer entry in `pnpm-lock.yaml`; `pnpm install`
writes it.

## The two transactions

Everything interesting in this application is two functions, and both are plain modules
rather than component logic so that they can be asserted under Node against a fixture.

**`src/open-content.js` — the open path.** It reads the widget entry's declared config
revision and the schema's target revision, calls the runner, and hands the returned
config to the editor and the returned chain to the notice. The runner completes as part
of open, so the notice appears with the form rather than arriving after it.

**This is the only module in this application that imports `@webnubs/migrate`**, and
`test/open-and-publish.test.js` asserts it by walking the source. Migration is an
AUTHORING-path concern (MIGRATE-033); a render path never calls the runner (MIGRATE-034),
and a widget's accumulated history is published on an entry point a host's render path
never resolves (MIGRATE-009, MIGRATE-011).

**`src/publish.js` — the publish path.** The gate runs first: the needs-attention
derivation over the post-migration config, and if it returns entries nothing at all is
written. When it passes, the config **and** the widget entry's `configVersion` are
written in **one operation**, on one returned envelope. That is the guarantee the
render-time refusal depends on: a publish that wrote one without the other would leave
stored content and its pinned module disagreeing, and the disagreement would surface in
front of a learner rather than in front of the author who caused it.

## The sequence a driver has to follow

The policy and accessibility gates serve `dist/` by path and drive exactly this:

1. Load the page. The toolbar shows the bundle identifier with a busy indicator and the
   editor region is skeletonized. The harness never renders a half-loaded widget.
2. The bundle resolves. The editor renders, and the migration notice appears with it —
   `Content updated from version 1 to version 4`, collapsed, with `Show what changed`.
3. Expand the disclosure. Three rows; the last carries the word for lossy in its own row.
4. Press **Publish content**. It refuses: the summary renders at the top of the form,
   focus moves to its heading, and the live region carries the refusal. Three fields are
   named — `Audience`, and `Weight` in each of the two hints.
5. Activate a refusal entry. Focus moves to that field.
6. Fill in the three fields and press **Publish content** again. It publishes, and the
   content view below the form shows the round-tripped document with `configVersion: 4`.

Step 4 is the demonstration. **The fixture content is expected not to publish cleanly on
the first attempt** — that is MIGRATE-044 and MIGRATE-045 working, not a defect in the
fixture: revision 3 of the widget added a required field with no default and revision 4
added another inside each hint, and the migration records are specified not to invent
values for either. `packages/migrate/test/fixtures/widget/README.md` carries the full
argument.

## The bundle, and what "integrity" means here

The harness resolves the fixture widget's two entry points and its schema, and checks
what it can: that the schema declares an integer `configVersion` and that the records
entry exports an array. That is a **shape** check and not a hash check, and the
distinction is worth stating rather than glossing. Real integrity is verified server-side
at install time against the manifest, which fails closed and produces the audit artifact;
this application has no server and no install step, so what it demonstrates is the
FAILURE STATE — the could-not-be-built copy, naming the artifact and attributing the
fault to the packaging rather than to the author (C-1).
