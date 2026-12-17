---
'@webnubs/host-runtime': patch
---

A widget that fails to mount no longer tells the reader its hash didn't match. The viewer shows
one notice for every load failure (a hash mismatch, a file that wouldn't load or run, a module
served with the wrong type), and it now says the file could not be loaded and that the browser
console names the cause.
