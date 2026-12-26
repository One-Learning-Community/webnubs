---
'@webnubs/host-runtime': minor
---

A widget on the runtime's base whose record is a running count can set `restoreAfterAction` on
its state. A record that arrives after the learner acted is then handed to it to add to its own,
and a save made before the first read of the record has answered is held and sent once when it
does. The audio and video widgets do this for time spent, so a returning learner who presses play
at once no longer writes over what they had. Other widgets are unchanged.
