---
'@webnubs/host-runtime': minor
---

The runtime supplies `@webnubs/widget-base/media`: the control bar for a recording (play or pause,
a position slider that speaks its time, the time, and optional speed and captions controls), its
stylesheet, and a player over an `<audio>` or `<video>` element. The video widget draws its
controls from it and gains a playback speed control; the new audio widget is its second user.
Both list it as an external, so they need this runtime or a later one.
