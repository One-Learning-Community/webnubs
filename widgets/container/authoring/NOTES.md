# Notes on the author's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Container's own FIELD catalog (FORM-028): every string an AUTHOR reads in the studio, shipped beside form-schema.json and covered by the install manifest's hashes on the same terms (FORM-029). It is NOT the runtime catalog at ./src/messages/en.json, which holds the strings a LEARNER reads. FORM-039 keeps the two stores separate, and a translator localising this widget's editor under SCHEMA-04 touches THIS file and nothing else. TWELVE catalogs existed before this package and it takes the count to FOURTEEN; the figure was counted on disk when the file was written and the command is recorded in the runtime catalog's opening note beside its output.

THIS FILE OPENS WITH `//author` RATHER THAN THE HOUSE'S BARE `//`, AND THE DEPARTURE IS THE POINT. The two catalogs are asserted DISJOINT BY KEY: the check takes the intersection of the two key sets and requires it to be empty, because a learner string that ends up in the author store is the single most likely mistake in a two-catalog widget and it is invisible in review — every individual string is correct and only the FILE is wrong. A comment key present in both files is the one key that makes that check impossible to write, and every sibling pair in this line shares `//` and would fail it today. That finding is recorded in this plan's summary rather than repaired from here, because the sibling catalogs are not this plan's files.

## Fields

THIS CATALOG CARRIES NO FIELD STRINGS, AND THE EMPTINESS IS AN ANSWER RATHER THAN AN OMISSION. A field catalog supplies the label and the help text for each `x-grout` annotation in ../form-schema.json, and that document declares no properties: everything an author writes about a container — the ordered slot list, each slot's plain-text label, the aggregation policy, the unattempted-child policy and the gating conditions — is authored on the container's ENVELOPE ENTRY under `02-content-envelope.md` §11 (ENVELOPE-031 through ENVELOPE-035), which is where the design puts it.

A FORM SCHEMA THAT ALSO OFFERED THOSE FIELDS WOULD BE A SECOND PLACE THE SAME FACT IS AUTHORED, which is the disagreement D-03 exists to prevent: the day the two disagreed, something would have to choose which of the author's two slot lists the learner is shown, and nothing in the specification says which. So the schema carries the version stamp the install gate requires and nothing else, and this file has nothing to label.

IT IS SHIPPED ANYWAY, EMPTY, RATHER THAN OMITTED. FORM-028 pairs a field catalog with a form schema, FORM-029 puts both under the install manifest's hashes, and a missing file is indistinguishable at the gate from a file that failed to publish. An empty catalog with a stated reason is an artifact a reader can check; an absent one is a question. If a later minor gives the container a genuinely container-owned authored field — one that is not a restatement of an envelope key — its label and its description belong here, and the argument above is the test that field has to pass first.
