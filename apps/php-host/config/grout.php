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
    |                      viewer.js (`webnubs:runtime`)
    |   player/<build>/    immutable, one directory per player build: the boot
    |                      scripts and the adapters (`webnubs:player`)
    |   widgets/<digest>/  immutable, one directory per installed module's
    |                      bytes (`webnubs:install`)
    |   studio/<build>/    immutable, one directory per author-page build
    |                      (`grout:studio`)
    |   author-index.js    shipped with the app, served as `?v=<digest>`
    |
    | The same directory is the base URL of the "primary" origin handed to the
    | viewer.
    |
    */

    'public_path' => 'grout',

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
    | publishes it to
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
    | WebNubs workspace
    |--------------------------------------------------------------------------
    |
    | `grout:studio` builds the author page's entry from a checkout of the WebNubs
    | workspace. A real deployment would not build on the server at all; this is the
    | local stand-in. The app lives
    | at apps/php-host, so the workspace root is two directories up.
    |
    */

    'workspace' => env('GROUT_WORKSPACE', dirname(base_path(), 2)),

    /*
    | The node binary the author page's save runs its server-side check with
    | (App\Grout\Authoring\ContentCheck), at request time, inside the web
    | server. A web server's PATH is often not a shell's (Herd's PHP-FPM has no
    | nvm on it), so the host configures itself: `grout:studio`,
    | run from a shell, records the node that ran it in
    | node_record. App\Grout\Support\NodeBinary then chooses GROUT_NODE when
    | set, else that record when it names an executable file, else `node` on
    | PATH, and a check that cannot start node logs which it chose and why.
    */

    'node' => env('GROUT_NODE'),

    'node_record' => storage_path('app/grout/node.json'),

    /*
    | The per-IP throttle (`throttle:grout`) on the JSON endpoints: the learner endpoints
    | (config/webnubs.php, `delivery`) and the authoring saves.
    */

    'requests_per_minute' => 300,

];
