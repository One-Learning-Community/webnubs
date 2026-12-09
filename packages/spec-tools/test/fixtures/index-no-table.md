# Fixture specification index — no index table at all

This document has a table, but it is not the index: its header carries neither a
`Document` cell nor a `Requirement ID prefixes` cell. It stands in for the
"Generated artefacts" table in the real index, which must not be mistaken for
the authoritative prefix list.

This paragraph is also the trap. It names both `Document` and
`Requirement ID prefixes` while explaining them, which is exactly what a
paragraph documenting the index looks like. A region locator that tested for
those labels as substrings of a node's text would select this paragraph, find no
rows in it, and crash — which is what the first version of the locator did. The
labels must be matched as whole cells of a delimited header row.

| File                | Produced from         | Notes                   |
| ------------------- | --------------------- | ----------------------- |
| `requirements.json` | every `protocol/*.md` | Generated and committed |

With no index table there is no definition of what a complete specification
would be, so the gate must refuse to run rather than report that every declared
section is populated — which would be true, and meaningless, over an empty
declared set.
