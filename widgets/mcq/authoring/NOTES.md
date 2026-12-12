# Notes on the author's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The widget's own FIELD catalog (FORM-028), shipped beside form-schema.json and covered by the install manifest's hashes on the same terms (FORM-029). It is the store FORM-039 keeps SEPARATE from the studio's chrome catalog and from this widget's own runtime catalog at src/messages/en.json: a translator localising this widget's editor under SCHEMA-04 touches this file and nothing else, and the strings a LEARNER reads are not in it. Four catalogs exist across this project and conflating any two produces a surface half in one language. It exists rather than being left to FORM-031's third tier because a widget that ships no catalog renders every label as its own key — correct behaviour, and not what a demonstration should show.
