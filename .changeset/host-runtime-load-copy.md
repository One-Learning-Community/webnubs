---
'@webnubs/host-runtime': minor
---

The viewer's notice for a widget that fails to mount now has two versions.

- Learners (the default) see "This activity couldn't be loaded. It isn't anything you did. Let
  your instructor know." There is no file address and no technical cause.
- A page where an author reads the notice passes the new `VIEWER_AUTHOR_EN` catalog as
  `strings`. Its notice names the file, says it could not be loaded, and adds one sentence for
  what went wrong: a hash that does not match, a file that would not download, a file that
  arrived but could not run (often because something it imports was served with the wrong
  content type), and so on.

Before this, every failure said the file's hash did not match, even when the hash was fine.
