---
'@webnubs/host-runtime': minor
---

The runtime supplies `@webnubs/widget-base/media`: the control bar for a recording (play or pause,
a position slider that speaks its time, the time, and optional speed and captions controls), its
stylesheet, and a player over an `<audio>` or `<video>` element. The video widget draws its
controls from it and gains a playback speed control; the new audio widget is its second user.
Both list it as an external, so they need this runtime or a later one. It also has a play meter,
which counts the seconds a recording has been playing and the seconds of it that have gone by,
and widgets on the runtime's base can now send a telemetry event's `extensions` envelope.

Widgets on the runtime's base now send one state write at a time. A save made while a write is in
flight waits for its answer, and saves made during that wait are sent as one write carrying the
newest state, so two saves in quick succession can no longer land in the wrong order. It has a one-button control for a short clip, which the flashcard uses
for a recording on a side of a card. A save still waiting when the widget
leaves the page is sent then, where before it was dropped.
