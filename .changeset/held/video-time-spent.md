---
'@webnubs/widget-video': minor
---

The video widget records how far the learner got: `progress.changed` at each quarter of the video
and at the end, with the clock time it was playing and how much of it went by beside each event
(`extensions["webnubs.media"]`, as the audio widget sends). It saves those counts and the reports
made. It now declares `readState`, `writeState` and `recordEvent` beside `announce`. It still
starts no attempt, sends no result, and saves nothing of its questions or of the position.
