---
'@webnubs/content-validate': patch
---

An error under a property whose name has a space, a `%` or a non-ASCII letter now points at
that property as a plain JSON Pointer (`/a b`), not a URI-encoded one (`/a%20b`), so it matches
the protocol checks' own pointers and resolves to the value.
