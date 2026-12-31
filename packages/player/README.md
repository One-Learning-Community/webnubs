# @webnubs/player

The learner page's glue, prebuilt. A host in any language writes an import map and a few inert
JSON blocks. It builds nothing.

A host installs the player. It never bundles it. The files in `dist/` are published as they are,
each one pinned by an integrity value in `player.json`, and a host serves them from a path that
names their build. Bundling them into your own build would drop the import map's integrity
checks and put a second copy of the viewer on the page. `webnubs/laravel` installs the player
with `php artisan webnubs:player`. A host in another language copies `dist/` to a static path and
reads `player.json` itself.

## What is in `dist/`

| File | What it is |
| --- | --- |
| `boot.js` | The page script. It mounts every placement on the page. |
| `frame-boot.js` | The same job inside a sandboxed frame document. |
| `adapter.js` | The fetch adapter: learner state, events and incidents over HTTP with a bearer token. |
| `port-adapter.js` | The same adapter shape over a `MessagePort`, for the frame side. |
| `grout-embed.js` | A self-contained bundle with no imports. It hosts one sandboxed frame. |
| `player.json` | The descriptor a host reads. |

## `player.json`

```json
{
  "format": 1,
  "dataFormat": 1,
  "boot": "boot.js",
  "frameBoot": "frame-boot.js",
  "imports": {
    "@webnubs/player/adapter": "adapter.js",
    "@webnubs/player/port-adapter": "port-adapter.js",
    "@webnubs/player/embed": "grout-embed.js"
  },
  "externals": ["@webnubs/viewer", "@webnubs/widget-base"],
  "files": { "boot.js": "sha384-...", "...": "..." },
  "build": "f2e53f61359f9376"
}
```

- `format` is the version of this file. `dataFormat` is the version of the data contract below
  that this player reads. A host refuses a player whose `dataFormat` it doesn't write.
- `boot` and `frameBoot` name the two page scripts. A host puts them on the page, with their
  integrity values from `files`.
- `imports` maps each bare specifier to the file that answers it.
- `externals` lists the specifiers the page's import map must also supply, because the player
  imports them and doesn't carry them. A host checks that its runtime supplies each one.
- `files` lists every `.js` file with its sha384 integrity.
- `build` is 16 hex characters: a digest of the whole of `dist/` except `player.json`, source maps
  included. It names one set of bytes, so a host can put a build at an immutable path.

## The bare specifiers

The player's scripts import each other and the viewer by bare name, and never by relative URL. The
page's import map is then the one place that chooses a URL, and it carries each file's integrity.
A specifier resolved against a script's own URL would skip both.

| Specifier | Answered by |
| --- | --- |
| `@webnubs/player/adapter` | `adapter.js` |
| `@webnubs/player/port-adapter` | `port-adapter.js` |
| `@webnubs/player/embed` | `grout-embed.js` |
| `@webnubs/viewer`, `@webnubs/widget-base` | Your runtime (`@webnubs/host-runtime`). Not part of this package. |

An import map uses top-level `imports` and `integrity` only, never `scopes`.

## The data contract (`dataFormat` 1)

A page holds one import map and one boot script, then a placement for each piece of content:

```html
<script type="importmap" nonce="...">{ "imports": {...}, "integrity": {...} }</script>

<div data-grout-placement>
  <script type="application/json" data-grout-data>{ ...block... }</script>
  <p data-grout-status>booting…</p>
  <div data-grout-viewer></div>
</div>

<script type="module" nonce="..." src=".../boot.js" integrity="sha384-..."></script>
```

`boot.js` mounts every `[data-grout-placement]`. A placement that fails says so in its own status
line, and the others still mount. The line is hidden (the `hidden` attribute) once everything in the
placement has mounted, and shown while loading and whenever something failed. A host can write a refusal the same way: a placement marked
`data-grout-refused` with only a `[data-grout-status]` line and no data block. The player skips a
placement that has that attribute or no `[data-grout-data]`, and leaves its status text and
`data-ok` exactly as written. It logs nothing for it. An unknown `dataFormat` is refused, never guessed
at.

The block shapes:

- Inline: `{dataFormat: 1, mode: "inline", origins, manifest, tokens, content, persistence}`
- Frame: `{dataFormat: 1, mode: "frame", frameUrl, title, hostOrigin, contentInstanceId, persistence}`
- Inside the frame document, `frame-boot.js` reads
  `{dataFormat: 1, origins, manifest, tokens, content, frame}` from the same three
  `data-grout-*` elements. `frame` is `{hostOrigin, capacityBytes, capacityProvenance}`.

`persistence` is `{stateUrl, eventsUrl, incidentsUrl, token, tokenRefreshUrl, csrfToken,
capacityBytes, capacityProvenance}`.

- `stateUrl` is a base with no trailing slash. The adapter appends `/{content}/{widget}`.
- `token` is a bearer token for one learner and one content id. Every request sends it.
- `tokenRefreshUrl` answers an expired token. The page posts the refused token, the content id and
  `csrfToken` to it with the page's session, and gets a new token back. `csrfToken` is spent only
  on that. A request with no session has no token to give, so `csrfToken` is left out of
  `persistence` then.
- `capacityBytes` and `capacityProvenance` say how much state the host will store, and where that
  number came from.

The learner's own key is in no block. The bearer token is the only credential the page holds.

`@webnubs/viewer` is imported only when an inline placement exists, so a frame-only page's import
map holds the player's entries alone.

## The shared live region

Screen-reader announcements go to one live region per document, never one per widget. The player
finds it by the attribute `[data-grout-live-region]`. If the host's page already has an element
with that attribute, the player uses it as it is. Otherwise it adds a visually hidden polite
region. In frame mode the region belongs to the outer page, because a live region inside an iframe
is unreliable across screen readers, and the frame's announcements are sent out to it.

## Embedding on your own

`grout-embed.js` has no imports. A third party loads it with a plain `<script type="module">` and
no import map.
