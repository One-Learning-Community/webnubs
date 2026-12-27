---
'@webnubs/widget-video': minor
---

The video widget plays a video file as well as a YouTube video. With `provider: "file"` it reads
`video`, an asset (FORM-064): the file's address, its caption files (`tracks`, WebVTT, one for
each language), a `poster` and a `transcript`. Captions start on in the page's language, the
Captions button turns them off and on, and a list chooses the language when there is more than
one. The transcript opens under the player. Intermissions, the fence, time spent and saved state
work as they do for a framed video. `videoId` is no longer required by the schema: the widget's
own check refuses a service whose setting is missing. The config revision stays 2.
