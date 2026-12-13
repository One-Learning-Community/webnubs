---
'@webnubs/installer': minor
'@webnubs/grout-spec': patch
---

A widget distribution now has a descriptor, `grout.json`, and the install manifest has two
forms (§8.7 of the module-topology chapter: `MODULE-033`..`-038`, `INTEGRITY-012`..`-014`). The
descriptor names the widget (`name`, `title`), its files by role, and the specifiers it expects
the host to resolve (`externals`, where `MODULE-009`'s declaration now lives). An install is an
archive with one integrity value, or a listed manifest of `{path, integrity}` files. Integrity
values are SRI base64; a host may also accept lowercase hex.

`@webnubs/installer` exports `checkDescriptor` and `checkListedManifest`, which return every
fault with its pointer and code, and the shared cases in `spec/cases/distribution/` hold them.
