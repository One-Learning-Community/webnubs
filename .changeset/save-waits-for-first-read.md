---
'@webnubs/host-runtime': minor
---

A widget on the runtime's base no longer writes its state before the first read of it has
answered. A save made in that window is held and sent once when the read answers, so a returning
learner who acts at once cannot overwrite the record the widget has not seen yet. A widget whose
record is a running count can set `restoreAfterAction` on its state to have a late record handed
to it to add to its own; the audio and video widgets do, for time spent.
