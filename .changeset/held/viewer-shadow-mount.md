---
'@webnubs/viewer': minor
'@webnubs/widget-base': minor
'@webnubs/conformance': minor
'@webnubs/widget-container': patch
'@webnubs/widget-fill-blanks': patch
'@webnubs/widget-flashcard': patch
'@webnubs/widget-matching': patch
'@webnubs/widget-mcq': patch
'@webnubs/widget-ordering': patch
'@webnubs/widget-rating': patch
'@webnubs/widget-short-answer': patch
'@webnubs/widget-true-false': patch
---

The viewer mounts everything inside its own shadow root. It adds one element to the root a
host hands it and nothing to the root itself; its styles are a constructed sheet, so a page
can run `style-src 'self'` with no `'unsafe-inline'`. Host styling is through the `--wn-*`
tokens only. widget-base's host-absent notice no longer uses a `<style>` element. The
specification moves to `0.5.0-draft` and adds MODULE-030: a widget must work inside a
shadow root it does not own. The conformance suite mounts every widget that way.
