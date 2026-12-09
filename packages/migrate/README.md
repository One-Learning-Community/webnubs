# @webnubs/migrate

The executable form of §6 through §11 of
[`spec/protocol/13-migrations.md`](../../spec/protocol/13-migrations.md). One
function, two exported constants, and no dependencies.

| Subpath | Contents |
|---|---|
| `.` | `run(records, config, declaredVersion, targetVersion)` — the migration runner |

`src/record.js` is not a published subpath. `WARNING_KINDS` and `resolveChain`
are exported from it for the tests and for a reader; the contract this package
offers a caller is the one function.

## The claim is totality, not the absence of side effects

"Pure" does two jobs in the specification and this package satisfies both, but
only one of them is the hard part.

§2 is about a *record's* transform: it must return the same value for the same
input in every environment, and must perform no input or output. That is an
obligation on a widget author, and nothing in this package can enforce it.

§7 is about *this runner*: it returns a result for every input, including inputs
for which a vendor's own code raises. That is the obligation this package
carries, and it is the one an implementation misses while believing it has both.
The specification says in as many words that neither property is evidence for the
other.

So `run()` never throws, for any arguments. Four routes would make a careful
implementation throw anyway, and none of them is a defect in the runner's own
code:

| Route | What comes back |
|---|---|
| A record's `migrate` raises | A `failed` entry, the chain stops, and the config is the last one a step produced successfully (MIGRATE-024, MIGRATE-025) |
| The record list has a hole in it | A `gap` entry, nothing applied, config unchanged (MIGRATE-029) |
| Two records claim one revision | A `duplicate-version` entry, nothing applied, config unchanged (MIGRATE-030) |
| The declared revision is ahead of the target | An `ahead-of-schema` entry, nothing applied, config unchanged (MIGRATE-031) |

A gap, a duplicate, and content ahead of its schema are all detected while
resolving the chain, before any transform is called. So none of them applies the
steps ahead of the defect and stops there: a prefix of a chain already known not
to complete leaves the document at a revision it neither started at nor can
finish at. Only a step that actually raised returns a partial config, because
there the work was attempted and some of it succeeded.

## The return

```js
import { run } from '@webnubs/migrate';

const { config, warnings } = run(records, entry.config, entry.configVersion, schema.configVersion);
```

Every `warnings` entry carries a `kind` from the closed five, and a `fromVersion`
and a `toVersion`, both integers (MIGRATE-019, MIGRATE-020). An `applied` entry
also carries the record's `changelog` and its `lossy` flag; a `failed` entry
carries the `changelog` and a `reason` string.

`lossy` is carried **verbatim from the record** and is never derived from the
run. It is the record author's declaration that the transform *can* fail to carry
data forward, so a step declaring itself lossy reports lossy even on a document
where it happened to lose nothing. A runner that compared the value before
against the value after would see a difference on every step — producing a
difference is what a step is for — and could not tell a deliberate restructuring
from a field it had nowhere to put.

No entry carries a stack trace, an exception object, or a path in the host's file
system (MIGRATE-026). Every entry is rendered to an author who has no
relationship with the machine the studio runs on.

## Zero dependencies, and why that is a test rather than a policy

This package declares nothing under `dependencies` and nothing under
`peerDependencies`. Not a workspace package, not a catalog entry.

It declares two things under `devDependencies` — `@webnubs/content-validate` and
`@webnubs/form-schema` — and that does not contradict the sentence above, for a
reason worth writing down rather than re-deriving. The purity walk starts at this
package's entry point and follows only what that graph reaches, so a dependency
that is named nowhere in `src/` is invisible to it. The two are named only by
`test/convergence.test.js`, which needs the install gate to verify the fixture
widget's four form schemas and the render-time validator to check that the
converged config is a shape the current schema still describes. Neither is
reachable from `src/run.js`, and if that ever stops being true the purity test is
the thing that will say so — it asserts over an enumerated set rather than a
denylist, so a specifier arriving from a test-time package would fail it without
anybody having had to predict which one.

That is not a preference about bundle size. `test/is-pure.test.js` walks the
module graph reachable from `src/run.js` as **source text** and asserts that the
set of non-relative specifiers it names is empty, and further that the collected
source reaches for no network entry point, no timer, and no accessor for the
global object. A dependency added here is therefore a failing test rather than a
design discussion — which is the only form in which "the runner is pure" is a
claim anybody can check.

The walk is over source text rather than over an imported module graph on
purpose. Importing this module would resolve through the loader, which applies
this package's own export map and would report success, because the module does
in fact load. Reading the files is what makes the specifier itself the thing under
test.

Reaching for an ambient global would satisfy the specifier assertion and break
the property anyway, which is why the third assertion exists: purity here means
totality *and* determinism, and the same function has to produce the same result
in a studio running in a browser and in a continuous-integration job running
under Node. That equality is what the convergence assertion behind MIG-02
actually asserts.

The tests run under the repository's root Vitest installation via the `node`
project, which is why no test runner is declared here either.

## The fixture widget

`test/fixtures/widget/` is a four-revision widget authored for MIG-02's
convergence assertion: four form schemas, three migration records, and a document
hand-authored at every revision. It is not a workspace member and it is not
shipped; its own README records what each revision is for and why the content
documents carry the holes they carry.

## Where this runs, and where it must not

MIGRATE-033 puts the chain on the authoring path, at the moment content is opened
for editing, because that is the one tier where a human is present to be told
what happened. MIGRATE-034 forbids a render path from running it at all, and
MIGRATE-011 forbids a render path from even resolving the entry point a widget
publishes its records on.

Nothing a learner does ever waits on a migration — not because migration is fast,
which would be a claim about every record any vendor will ever ship, but because
by the time content is rendered the migration has already happened.
