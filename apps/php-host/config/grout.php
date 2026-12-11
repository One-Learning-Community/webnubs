<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Public root
    |--------------------------------------------------------------------------
    |
    | Everything the browser loads for Grout lives under public/<public_path>,
    | and every script URL there is immutable or versioned by its bytes:
    |
    |   runtime/<build>/   immutable, one directory per runtime build: the
    |                      host-provided modules, their shared chunks and
    |                      viewer.js (`grout:runtime`)
    |   widgets/<digest>/  immutable, one directory per installed module's
    |                      bytes (`grout:install`)
    |   studio/<build>/    immutable, one directory per author-page build
    |                      (`grout:studio`)
    |   boot.js,           shipped with the app, served as `?v=<digest>`
    |   adapter.js
    |
    | The same directory is the base URL of the "primary" origin handed to the
    | viewer.
    |
    */

    'public_path' => 'grout',

    /*
    |--------------------------------------------------------------------------
    | Installed widget modules
    |--------------------------------------------------------------------------
    |
    | Where `grout:install` writes verified widget modules. Recorded paths are
    | relative to the public root above, so this must stay inside it.
    |
    */

    'widgets_dir' => 'widgets',

    /*
    |--------------------------------------------------------------------------
    | Runtime builds
    |--------------------------------------------------------------------------
    |
    | `grout:runtime` publishes each build to public/<public_path>/<runtime_dir>/
    | <build>/, where <build> is the first 16 hex of the build's tree digest,
    | and records the active one in runtime_record as {"build":"<build>"}. A
    | page served with no valid record answers 503 naming the command.
    |
    */

    'runtime_dir' => 'runtime',

    'runtime_record' => storage_path('app/grout/runtime.json'),

    /*
    | Staging for builds and installs. Outside the web root, so a partial build or a
    | temp copy is never fetchable by URL, and on the same filesystem as public/, so
    | publishing is one atomic rename() and placing a module one link(). Both
    | commands refuse if that ever stops being true.
    */

    'runtime_staging' => storage_path('app/grout/runtime-incoming'),

    'install_staging' => storage_path('app/grout/install-incoming'),

    /*
    |--------------------------------------------------------------------------
    | Authoring inputs
    |--------------------------------------------------------------------------
    |
    | Where `grout:install` stores a widget distribution's non-module files: its
    | element manifest, form schema, locale catalogs and migrations entry, at
    | <authoring_root>/<first 16 hex of sha256>/<canonical name>. Content-addressed
    | and never overwritten, so old versions stay, exactly as for modules.
    |
    | PRIVATE, deliberately not under public/:
    |  - the migrations entry is authoring-only (MIGRATE-011), and outside the web
    |    root its only URL is the author page's authoring-file route, which no
    |    render page references;
    |  - a controller (the author page's AuthoringFileController) serves these with the headers a
    |    static file under public/ cannot get here (Content-Type, nosniff,
    |    Cache-Control: immutable);
    |  - they are inputs to an authoring surface that will need access control,
    |    and a public URL cannot be retracted.
    |
    | A sibling of install_staging on the same filesystem, so placing a file is
    | one link(); the installer refuses if that ever stops being true.
    |
    */

    'authoring_root' => storage_path('app/grout/authoring'),

    /*
    |--------------------------------------------------------------------------
    | The author page
    |--------------------------------------------------------------------------
    |
    | `/author/content/{content}/widgets/{widget}` edits one widget entry's config
    | in the studio form and publishes it. There is NO AUTHENTICATION yet: anyone
    | who can reach the host can change its content through it. So every author
    | route (the page, its save and its authoring files) answers 404 unless this
    | is strictly `true`, and a content page links its author pages only then.
    |
    | Default: on only when APP_ENV is `local`. Read through env() because a
    | config file loads before environment detection, so app()->environment()
    | is not available here. GROUT_AUTHORING_ENABLED=true|false overrides it.
    |
    */

    'authoring' => [
        'enabled' => env('GROUT_AUTHORING_ENABLED', env('APP_ENV') === 'local'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Host conformance
    |--------------------------------------------------------------------------
    |
    | The host conformance tier (packages/conformance, `host-cli.js run
    | conformance/grout-host.json`) mounts its probe in content instances
    | marked `conformance` (ConformanceContentSeeder) and asks the host's own
    | services questions through the `grout:conformance:*` commands.
    |
    | Gated exactly as the author page is. Unless this is strictly `true`:
    |  - a conformance content instance does not exist: ContentInstance's
    |    global scope hides it, so its content page, operator page, state,
    |    events and incidents all answer 404;
    |  - every `grout:conformance:*` command and the seeder refuse, non-zero.
    | The content index never lists a conformance instance, flag or not.
    |
    | Default: on only when APP_ENV is `local`, read through env() for the
    | reason given above. GROUT_CONFORMANCE_ENABLED=true|false overrides it.
    |
    */

    'conformance' => [
        'enabled' => env('GROUT_CONFORMANCE_ENABLED', env('APP_ENV') === 'local'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Studio builds
    |--------------------------------------------------------------------------
    |
    | `grout:studio` builds the author page's Vue entry (resources/studio) and
    | publishes it exactly as `grout:runtime` publishes the runtime: to
    | public/<public_path>/<studio_dir>/<build>/, <build> the first 16 hex of the
    | output's tree digest, staged under storage/ first and recorded as active in
    | studio_record. The author page answers 503 naming the command without one.
    |
    */

    'studio_dir' => 'studio',

    'studio_record' => storage_path('app/grout/studio.json'),

    'studio_staging' => storage_path('app/grout/studio-incoming'),

    /*
    |--------------------------------------------------------------------------
    | Host-provided runtime modules
    |--------------------------------------------------------------------------
    |
    | MODULE-005 obliges a host to supply the widget substrate itself, and
    | MODULE-023 obliges it to map every bare specifier a widget externalises
    | to a pinned URL. This table is the single source for both the import map
    | the page emits and what `grout:runtime` builds, so they cannot drift.
    |
    | `resolve_via` => 'lit' resolves the specifier from inside `lit` itself,
    | so the page gets the exact module graph lit loads and one
    | ReactiveElement identity, not a second copy satisfying every range.
    |
    | A `substrate` entry marks the row of a widget substrate (`lit`, `solid-js`) and
    | carries what MODULE-003 and MODULE-004 ask of the host for it: the published
    | version `range`, and the `lowest` and `highest` versions the conformance suite
    | ran against. A substrate is published as the one version this host supplies
    | until the suite has run at both ends of a wider range, so all three are that
    | version today. SubstrateClaims reads them from here for the operator view, and
    | SubstrateClaimTest checks them against pnpm-workspace.yaml's catalog.
    |
    | The `@webnubs/widget-base` subpaths are imported by a kit nub or the MCQ,
    | and ContentPageTest checks this table against widget-base's exports.
    |
    */

    'runtime_modules' => [
        'lit' => ['file' => 'lit', 'substrate' => ['range' => '3.3.3', 'lowest' => '3.3.3', 'highest' => '3.3.3']],
        'lit-html' => ['file' => 'lit-html', 'resolve_via' => 'lit'],
        'lit-element' => ['file' => 'lit-element', 'resolve_via' => 'lit'],
        '@lit/reactive-element' => ['file' => 'lit-reactive-element', 'resolve_via' => 'lit'],
        '@webnubs/widget-base' => ['file' => 'widget-base'],
        '@webnubs/widget-base/lit' => ['file' => 'widget-base-lit'],
        '@webnubs/widget-base/state' => ['file' => 'widget-base-state'],
        '@webnubs/widget-base/text' => ['file' => 'widget-base-text'],
        '@webnubs/widget-base/keys-single' => ['file' => 'widget-base-keys-single'],
        '@webnubs/widget-base/slots' => ['file' => 'widget-base-slots'],
        '@webnubs/widget-base/attempts' => ['file' => 'widget-base-attempts'],
        '@webnubs/widget-base/drag' => ['file' => 'widget-base-drag'],
        '@webnubs/widget-base/core' => ['file' => 'widget-base-core'],
        '@webnubs/widget-base/solid' => ['file' => 'widget-base-solid'],
        'solid-js' => ['file' => 'solid', 'substrate' => ['range' => '1.9.20', 'lowest' => '1.9.20', 'highest' => '1.9.20']],
        'solid-js/web' => ['file' => 'solid-web'],
        'solid-js/store' => ['file' => 'solid-store'],
        'solid-js/html' => ['file' => 'solid-html'],
        '@webnubs/markdown' => ['file' => 'markdown'],
        '@webnubs/markdown/tiers' => ['file' => 'markdown-tiers'],
    ],

    /*
    |--------------------------------------------------------------------------
    | WebNubs workspace
    |--------------------------------------------------------------------------
    |
    | `grout:runtime` builds the runtime modules from a checkout of the WebNubs
    | workspace. A real deployment would pull them from published packages or
    | a CDN at pinned immutable URLs; this is the local stand-in. The app lives
    | at apps/php-host, so the workspace root is two directories up.
    |
    */

    'workspace' => env('GROUT_WORKSPACE', dirname(base_path(), 2)),

    /*
    | The node binary the author page's save runs its server-side check with
    | (App\Grout\Authoring\ContentCheck), at request time, inside the web
    | server. A web server's PATH is often not a shell's (Herd's PHP-FPM has no
    | nvm on it), so the host configures itself: `grout:runtime` and
    | `grout:studio`, run from a shell, record the node that ran them in
    | node_record. App\Grout\Support\NodeBinary then chooses GROUT_NODE when
    | set, else that record when it names an executable file, else `node` on
    | PATH, and a check that cannot start node logs which it chose and why.
    */

    'node' => env('GROUT_NODE'),

    'node_record' => storage_path('app/grout/node.json'),

    /*
    |--------------------------------------------------------------------------
    | Bearer tokens and isolation
    |--------------------------------------------------------------------------
    |
    | token_ttl: the lifetime, in seconds, of the bearer token a content page is
    | given for the state, events and incidents endpoints (the frame-isolation
    | spec, 2026-09-30). The page refreshes through POST /grout/tokens.
    |
    | isolation: `inline` runs the viewer in the content page; `frame` runs the
    | whole page in one sandboxed, opaque-origin iframe behind grout-embed.js. A
    | deployment decision, never a per-request one; any other value fails boot.
    |
    | token_refresh_grace: how long after expiry a token still proves its learner
    | to POST /grout/tokens. The bearer endpoints do not touch the session, so an
    | active learner's session can lapse while they work; the expired token is
    | what keeps them the same learner. Past the grace, a refresh needs a live
    | session learner, and without one it is refused, never given a new learner.
    |
    */

    'token_ttl' => (int) env('GROUT_TOKEN_TTL', 7200),

    'token_refresh_grace' => (int) env('GROUT_TOKEN_REFRESH_GRACE', 86400),

    'isolation' => env('GROUT_ISOLATION', 'inline'),

    /*
    |--------------------------------------------------------------------------
    | Learner state and telemetry persistence
    |--------------------------------------------------------------------------
    |
    | capacity_bytes is the whole-attempt capacity this host declares to the
    | viewer: one total per (learner, content), shared by every widget plus the
    | record's own framing, in encoded UTF-8 bytes (STATE-008/-011/-012).
    | STATE-010 obliges a host to accept at least 4096; StateStore refuses a
    | smaller figure at construction rather than declaring one it may not.
    |
    | capacity_provenance is carried to the viewer and to the operator page
    | and interpreted by neither. It names who decided the figure.
    |
    | A state PUT's raw body is refused as `budget` before it is decoded when
    | it exceeds 4 x capacity. The worst JSON escape expansion is 3:1 (a
    | 12-byte \uXXXX\uXXXX pair for one 4-byte character), so an unpadded body
    | over roughly 3 x capacity cannot carry a value that fits; the fourth
    | multiple is headroom for the {"value": ...} wrapper and whitespace.
    |
    | max_event_bytes caps one POSTed telemetry event body (413 beyond it).
    | requests_per_minute is the per-IP throttle on the JSON endpoints.
    |
    */

    'persistence' => [
        'capacity_bytes' => (int) env('GROUT_STATE_CAPACITY_BYTES', 65536),
        'capacity_provenance' => 'grout-host-database',
        'max_event_bytes' => 16384,
        'requests_per_minute' => 300,
    ],

];
