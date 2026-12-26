# `@webnubs/widget-audio`

One recording a learner plays, under a title, with an optional transcript. There is no question
and no score. The widget reports how far the learner has listened and, once, that the recording
played to its end.

## Why it exists in this project

It is the second user of the shared media controls. The video widget drew its own play button,
slider and time; this widget needed the same bar, so the bar moved into
`@webnubs/widget-base/media` and both draw it from there. It is also the first widget to mark a
field as recommended (`x-grout.recommended`, FORM-061): the transcript is optional, and the editor
says it is better filled in without refusing anything.

## Settings

| Field        | What it is                                                                       |
| ------------ | -------------------------------------------------------------------------------- |
| `audio`      | The address of the audio file. https, with an attribution entry in the content.  |
| `title`      | The recording's name. Every learner sees it; it names the controls.              |
| `transcript` | Optional, recommended. What is said, as Markdown, for a learner who cannot hear. |

A recording with no speech still deserves a line in `transcript` saying what it is.

## What the learner sees and does

- **The title**, then the controls: play or pause, a position slider, the time, and a playback
  speed (0.75× to 2×). The learner may move the slider freely.
- **Show transcript**, when the author wrote one. It opens under the controls and closes again.
- **If the file cannot be played**, one line says so in place of the controls, and the host
  announces it. The title and the transcript stay.

Everything works by keyboard: Tab reaches each control in reading order, Enter or Space plays,
the arrow keys move the slider, and the slider speaks its time ("0:42 of 2:05").

## What it reports

- `attempt.started` on the first play.
- `progress.changed` at a quarter, a half and three quarters of the recording, each once, as
  playback passes them, and `1` when the recording ends.
- `result.unscored` once, when the recording plays to its end.

Progress is the furthest point reached while playing. The learner may move the slider freely, and
one who skips ahead and plays from there is counted from there: this widget does not check that
every second was heard. Completion is the recording playing to its end. Moving a stopped recording
to its end is not completion. While the browser does not know the recording's length (some
streams), the quarters cannot be worked out, the slider has nowhere to go, and only the end is
reported.

## Saved state

`{ "v": 1, "p": 42 }`, plus `"c": 1` once finished. `p` is the furthest second reached. A returning
learner picks up there; a learner who finished starts from the beginning and nothing more is
reported. The length is not stored, so a replaced, shorter file only moves the pick-up point to
its end, less a second. It is saved at each quarter, on pause, at the end, and when the widget
leaves the page.

Two limits, both accepted:

- The record belongs to the widget's place in the content, not to the file. If an author points
  the widget at a different recording, a learner's progress and finished mark carry over to it.
- A returning learner who presses Play before their saved record has arrived keeps what they do
  now, as in every widget, so a finished mark can be lost and completion reported a second time.
  The record usually arrives before anyone can press anything.

## What a host must allow

The page's content policy must let media load from wherever the file lives (`media-src`). A page
that blocks it gets the "could not be played" line, not a broken player.

The file server should answer byte-range requests, as nearly all do. A browser seeks in a recording
by asking for a range, and one that is sent the whole file again may go back to the start.

## Not built

- No captions track and no waveform. Audio has no picture to caption; the transcript is the text
  alternative.
- No autoplay, no looping, no playlist.
- No recording by the learner.
- No rule that the learner must listen in order.

## Tests

`test/state.test.js` covers the record. `test/browser/` covers the element with a stand-in player
the tests drive (`static createPlayer`), and `real.test.js` uses the real player on the real
example file. The accessibility spec is `packages/conformance/tests/audio-a11y.spec.js`.
