# `@webnubs/widget-video`

A video with intermissions. It plays an embedded YouTube video, or a video file of your own with
its captions, and pauses at authored times to
show another nub, such as a multiple-choice question at 1:30 or a fill-in-the-blanks at 4:10. When
the learner continues, the video picks up where it stopped.

It's a container, like `widgets/container`, the stepper. The host puts each nub in a named slot and
tells the container what it needs to know. The difference is that this container presents its
slots on a timeline rather than as steps.

## How an author sets one up

The video itself is the widget's config, set in `form-schema.json`:

| Field      | What it is                                                                         |
| ---------- | ---------------------------------------------------------------------------------- |
| `provider` | Where the video comes from: `"youtube"`, or `"file"` for a video file of your own.   |
| `videoId`  | For YouTube: the video's eleven-character ID, such as `dQw4w9WgXcQ`. Never a URL.  |
| `video`    | For a file: an asset, `{src, tracks, poster, transcript}`. See "A video file".      |
| `title`    | A few words naming the video. Screen readers announce it as the player's name.     |
| `intermissions` | A list of `{ "at": <seconds>, "slot": "<slotId>" }`, kept in time order. Optional. |

Each intermission is a time and a slot field (configVersion 2). `at` is how many whole seconds into
the video it appears; `slot` is the id of a slot on the container's entry in the content envelope,
which says which nub fills it and what it's called. The settings and the entry name the same slots
in the same order (spec `ENVELOPE-048`), and an editor keeps the list sorted by time
(`x-grout.sortBy`, spec `FORM-059`). If a slot has no time in the settings the video says so and
plays nothing.

Revision 1 kept each time on the entry's slot. Its migration (`migrations.js`, exported as
`./migrations`) can't read the entry, so it writes an empty list and the host asks the author to
place each intermission again.

## A video file

With `provider` set to `"file"`, the widget plays the asset in `video` in a `<video>` element,
under the same controls, with the same intermissions and the same time spent:

| Member              | What it is                                                                          |
| ------------------- | ----------------------------------------------------------------------------------- |
| `video.src`         | The file's address. https, with an attribution entry in the content.                |
| `video.tracks`      | Caption files, one for each language: `{src, lang, label, kind}`. WebVTT.           |
| `video.poster`      | Optional. A still shown before the video plays.                                     |
| `video.transcript`  | Optional, recommended. Markdown, shown under the player behind **Show transcript**. |

A host's "Choose an asset" fills all of it in from what its library holds, so captions travel
with their video. An author can change any of it, or type it by hand.

- **Captions** start on, in the page's language when there is a file for it, and the first file
  otherwise. The Captions button turns them off and on. With more than one file a list beside it
  chooses the language. A file with no caption files gets no button.
- `kind` is `captions` (sounds as well as speech) unless a track says `subtitles`.
- **A caption file on another origin** needs that origin to allow cross-origin reads, and the
  browser then asks for the video file the same way, so its server must allow that too. When every
  caption file is served by the page's own origin, nothing is asked of the video's server.
- The browser's own controls are not shown: a native scrub bar would carry a learner past a
  locked intermission.
- A play that did not come from the controls (a media key, the browser's picture-in-picture
  window) is stopped and started again through them, so an intermission due at that moment still
  opens and a locked one still holds. Picture-in-picture, casting and the browser's own menu on the
  video are turned off where the browser allows it.
- A caption file or a poster the widget will not load (not https, or a caption file with no
  language) is refused when the content is checked, so a video is never published with captions
  that would not appear.
- In a page with no origin of its own (a sandboxed frame without `allow-same-origin`), every
  caption file counts as being on another origin.
- A `video` left in the settings while `provider` is `"youtube"` is ignored by the widget. A host
  still checks its attribution.

## Making a learner answer before going on

The widget has no setting for this. It's done with the host's ordinary gates. The author gates each
intermission on the one before it being complete. In grout-host, the container editor's "Require
answers to continue" checkbox writes that chain of gates for them.

The host works out which intermissions are available and tells the widget. The widget stops
playback at the first one it's told is locked. The learner can't play or seek past that moment.

This is deliberately looser than "you can't pass 1:30 until you've answered the question at 1:30".
A learner can watch up to the *next* intermission before answering the current one. That's because
the spec never shows a container whether its children have been answered. A container only learns
which slots are available, so the first locked slot is the only place it can stop.

## What the learner sees and does

- **The video**, with its own play/pause button, a position slider, the time, a playback speed
  control and a captions toggle. The controls are the shared ones in
  `@webnubs/widget-base/media`, which the audio widget uses too. YouTube's controls are hidden, because the widget can't stop a learner dragging
  YouTube's own slider past a locked intermission.
- **At each intermission**, the video pauses and the nub appears in its place, under the
  intermission's label. Focus moves to that label, and the host announces "Intermission: Check-in".
  The Continue button closes it and resumes the video from that moment.
- **Two intermissions at the same moment** open one after the other at a single pause.
- **A list of every intermission**, as buttons in time order. This is the way to each nub that
  doesn't depend on seeing the video. Any intermission can be opened from here at any time. If
  the video was stopped at an intermission when the learner did that, Continue brings them back
  to it. A locked one shows Locked on its button, and its panel says Locked with no Continue
  button. None of these buttons is ever disabled, because a disabled button drops out of the
  keyboard order.
- **Changing the video** starts over: nothing shown with the old video counts as shown.
- **Captions** are turned on by default. The widget can turn them on, but it can't create them, so
  check that the video has captions.

Seeking over an intermission doesn't open it. Playing through one that's already been shown in
this visit doesn't pause again.

## What this widget does not do

- **No other video services, and no streaming.** YouTube, or a plain video file the browser can
  play (MP4, WebM). `WidgetClass.providers` is where another would go.
- **No YouTube script.** The usual way to control a YouTube player is to load
  `youtube.com/iframe_api` into the page. That's unpinned third-party code, so this widget talks to
  the player frame with messages instead (`src/providers/youtube.js`). YouTube doesn't document
  that message format. It has been stable for years, but if it changes, that one file changes.
- **It remembers nothing.** A reload starts the video from the beginning. Like the stepper, it
  stores no learner state.
- **No score.** The host pushes the activity's score, and this widget accepts it and doesn't show
  it. Each nub reports its own result.
- **It never looks inside a nub.** It doesn't read anything off a child, and it doesn't reach into
  the light DOM. `test/container-boundary.test.js` checks the source for that.
- **Nesting.** An intermission may hold another container, such as a stepper of questions. It scores
  in the video by its own aggregate (`CONTAINER-032`).

## Two problems you'll meet

- **After a reload, the gates lock again.** The viewer rebuilds gating only from the current visit,
  so a learner who answered the first intermission and reloads is stopped at the second one again,
  even though the first shows their saved answer. This is a known viewer gap, not something this
  widget can fix.
- **A nub that fails to load never completes.** If the next intermission is gated on it, the video
  stops there for good. The stepper has the same problem; here it's more visible.

## What a host page needs

The page's Content Security Policy must allow the player frame:
`frame-src https://www.youtube-nocookie.com`. If the frame is blocked, or the player doesn't answer
within 15 seconds, the widget says so instead of showing a blank box.

## Time spent

The widget records how far the learner got through the video, and nothing about the questions,
which report for themselves.

- It sends `progress.changed` as each quarter of the video is passed (`0.25`, `0.5`, `0.75`) and
  `1` at the end, each at most once. A quarter the learner jumped over is not sent, and neither is
  the end when a stopped video was dragged there.
- Beside each of those events, under `extensions["webnubs.media"]`, it sends `secondsSpent` (clock
  time the video was playing) and `secondsPlayed` (how much of the video went by). A learner who
  drags to the end and lets it finish is reported as finished with a few seconds of each. At
  double speed the first is about half the second.
- It starts no attempt and sends no result. A host works out whether a video's questions were
  attempted or completed from the questions.
- It saves the reports made and the two counts, so a returning learner goes on from them. It does
  not save the position: a reload starts the video from the beginning.
- It saves on a pause, at each report and when it is taken off the page. A tab closed mid-play
  loses what was watched since the last of those.

The counts have the limits the audio widget's have: they are what the player reported, a tab left
playing counts as watching, and a host that ignores `extensions` sees only the progress.

## What the module exports

| Export             | What it is                                                                |
| ------------------ | ------------------------------------------------------------------------- |
| `WidgetClass`      | The element class (`MODULE-011`).                                         |
| `suggestedTagName` | `webnubs-video`, a suggestion. The host decides the real name.            |
| `capabilities`     | `['readState', 'writeState', 'recordEvent', 'announce']`.                 |

## Commands

```sh
pnpm --filter @webnubs/widget-video build   # one ES module into dist/, with its map and element manifest
pnpm --filter @webnubs/widget-video size    # the byte budget in .size-limit.json
pnpm vitest run widgets/video               # the node tests and the browser tests
pnpm gate:determinism                       # builds everything twice and compares the bytes
```

The browser tests never reach YouTube. They replace the player with a fake one through
`WidgetClass.providers` and frame a blank page.
