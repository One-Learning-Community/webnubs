# @webnubs/player

The learner page's glue, prebuilt. A host in any language writes an import map and a few inert
JSON blocks; it builds nothing.

`dist/player.json` (format 1) is the file a host reads: `boot` and `frameBoot` (the two page
scripts), `imports` (the bare specifiers `@webnubs/player/adapter`, `/port-adapter` and `/embed`
and the file each names), `externals` (what the page's import map must also supply:
`@webnubs/viewer`, `@webnubs/widget-base`), every `.js` file with its sha384 integrity, and
`build`, a digest of the whole of `dist/` that names one set of bytes.

## The data contract (`dataFormat` 1)

`boot.js` mounts every `[data-grout-placement]` on the page. Each holds a
`<script type="application/json" data-grout-data>` block, a `[data-grout-status]` line and a
`[data-grout-viewer]` element. A placement that fails says so in its own status line and the
others still mount. An unknown `dataFormat` is refused, never guessed at.

- Inline: `{dataFormat: 1, mode: "inline", origins, manifest, tokens, content, persistence}`
- Frame: `{dataFormat: 1, mode: "frame", frameUrl, title, hostOrigin, contentInstanceId, persistence}`
- Inside the frame document, `frame-boot.js` reads `{dataFormat: 1, origins, manifest, tokens, content, frame}`.

`persistence` is `{stateUrl, eventsUrl, incidentsUrl, token, tokenRefreshUrl, csrfToken,
capacityBytes, capacityProvenance}`. `@webnubs/viewer` is imported only when an inline placement
exists, so a frame-only page's import map holds the player's entries alone.

`grout-embed.js` is a self-contained bundle with no imports: a third party loads it with a plain
`<script type="module">` and no import map.
