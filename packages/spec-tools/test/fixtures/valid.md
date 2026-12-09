# Fixture: a well-formed specification document

This introduction is ordinary prose. Nothing here is normative and nothing here
may appear in an extracted record.

## Section one

#### FIXTURE-001

> A conformant widget **MUST** expose a `focus()` method that returns a boolean
> indicating whether focus was taken.

**Target:** widget

Rationale (non-normative): this paragraph exists to be excluded. If any part of
it reaches a requirement's `text`, the extractor is reading past the blockquote
and the guarantee that rationale is non-normative by construction is false.

```text
+-----------+      focus()      +-----------+
|   host    | ----------------> |  widget   |
+-----------+ <---------------- +-----------+
                   boolean
```

The diagram above is also under the FIXTURE-001 heading, and is also excluded.

#### FIXTURE-002

> A conformant host **SHOULD NOT** assume a widget has finished rendering before
> the widget has said so.

**Target:** host

## Section two

#### SAMPLE-007

> A widget distribution **MAY** provide a standalone registration sidecar.

**Target:** widget

Trailing prose. Non-normative, like everything outside a blockquote.
