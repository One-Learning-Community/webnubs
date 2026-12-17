---
'@webnubs/player': patch
---

The player's files are fully minified, which halves what a page downloads for them; the source
map beside each file keeps stack traces readable. The integrity values in `player.json` change
with the files. Licence comments of bundled code are kept. The player's behaviour is unchanged.
