---
'@webnubs/widget-audio': minor
'@webnubs/widget-video': minor
'@webnubs/widget-base': minor
---

A new widget, audio: one recording a learner plays, under a title, with an optional transcript
marked recommended. No question and no score. It reports progress at each quarter as playback
passes it and completion once, when the recording ends, and a returning learner picks up where
they got to.

`@webnubs/widget-base` gains `./media`, the shared control bar and element player. The video
widget's controls come from it, markup and parts unchanged, and it gains a playback speed control
(0.75× to 2×). Both widgets list `@webnubs/widget-base/media` as an external and need a host
runtime that supplies it.
