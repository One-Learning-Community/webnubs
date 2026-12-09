# `@webnubs/installer`

The reference implementation of install-time verification — tier 1 of
[`spec/protocol/03-module-topology.md`](../../spec/protocol/03-module-topology.md) §8,
the only integrity guarantee the Grout specification claims.

It discharges four normative requirements:

| Requirement | Obligation |
| --- | --- |
| `INTEGRITY-001` | Verify each widget module's content hash against the manifest **before** the module is installed |
| `INTEGRITY-002` | Reject an install whose computed hash does not equal the manifest's, and report the mismatch to the administrator |
| `INTEGRITY-003` | Reject an install whose manifest records a hash in an algorithm this host does not implement, rather than proceeding without verifying |
| `MODULE-009` | Read a widget distribution's declared externals and compare them against what the deployment supplies |

## This is a reference, not the only conforming implementation

Every requirement above is `Target: host`, and every one of them is written
language-neutrally. A PHP host satisfies them with `hash_file()`; nothing in the
specification obliges a host to run Node, and nothing here should be read as though it did.
This package exists so that the requirements have *an* implementation to point at and so
the conformance suite has a subject to grade — the suite reaches it as a subprocess and
never imports it, exactly as it reaches an installer written in any other language.

## What it is not

It is not an integration guide, and it deliberately does not tell you how to wire an
installer into a host application. What a host does with bytes it has accepted is the
host's business; a reference that invented a directory layout would be read as part of the
protocol.
