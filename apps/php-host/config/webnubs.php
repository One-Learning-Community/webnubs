<?php

return [

    /*
    |--------------------------------------------------------------------------
    | The widget registry
    |--------------------------------------------------------------------------
    |
    | Where `webnubs:install` puts what it installs. Grout's layout is kept as it was:
    |
    |   modules    public/grout/widgets/<first 16 hex of sha256>/<file>
    |   authoring  storage/app/grout/authoring/<first 16 hex of sha256>/<canonical name>
    |
    | Both are local disks defined in config/filesystems.php. The authoring files are
    | private: no URL reaches them but the author page's authoring-file route.
    |
    | `staging` stays on the same filesystem as public/, because the local placement
    | puts a file in place with one link().
    |
    */

    'registry' => [
        'module_disk' => 'grout_public',
        'module_prefix' => 'grout',
        'widgets_dir' => 'widgets',

        'authoring_disk' => 'grout_authoring',
        'authoring_prefix' => '',

        'staging' => storage_path('app/grout/install-incoming'),

        'max_archive_bytes' => 10 * 1024 * 1024,
        'max_entry_bytes' => 5 * 1024 * 1024,
    ],

    /*
    |--------------------------------------------------------------------------
    | Authoring files
    |--------------------------------------------------------------------------
    |
    | The editor's form schema, catalogs and migrations, served from private storage on this
    | origin by webnubs/laravel's authoring route, under /author/files. Off unless authoring is
    | switched on (D-10): AuthoringEnabled answers 404 otherwise.
    |
    */

    'authoring' => [
        'routes' => true,
        'prefix' => 'author/files',
        'middleware' => ['web', \App\Http\Middleware\AuthoringEnabled::class],
    ],

    /*
    |--------------------------------------------------------------------------
    | Learner delivery
    |--------------------------------------------------------------------------
    |
    | The learner pages and endpoints are webnubs/laravel's: the state, events, incidents and
    | token routes under /grout (the package's own default routes, switched on here), the player
    | page glue, the runtime and the player. The state, events and incidents endpoints take no
    | session and no CSRF: the bearer token is their only credential, so the host adds only a
    | throttle. The token refresh is a session + CSRF write.
    |
    | isolation: `inline` runs the viewer in the content page; `frame` runs it in one sandboxed,
    | opaque-origin iframe. A deployment decision; any other value fails the request.
    |
    | capacity_bytes is the whole-attempt capacity this host declares to the viewer
    | (STATE-008/-011/-012); STATE-010 obliges at least 4096, and a smaller figure fails at
    | construction. capacity_provenance names who decided the figure.
    |
    | token_refresh_grace: how long after expiry a token still proves its learner to the refresh.
    |
    | `webnubs:runtime` and `webnubs:player` install the prebuilt runtime and player under
    | public/grout/runtime/<build>/ and public/grout/player/<build>/.
    |
    */

    'delivery' => [
        'routes' => true,
        'prefix' => 'grout',
        'bearer_middleware' => ['throttle:grout'],
        'refresh_middleware' => ['web', 'throttle:grout'],
        'assets_url' => env('GROUT_ASSETS_URL'),
        'runtime_dir' => 'runtime',
        'player_dir' => 'player',
        'isolation' => env('GROUT_ISOLATION', 'inline'),
        // The video widget frames YouTube's privacy-enhanced player (widgets/video/README.md).
        'frame_sources' => ['https://www.youtube-nocookie.com'],
        'token_ttl' => (int) env('GROUT_TOKEN_TTL', 7200),
        'token_refresh_grace' => (int) env('GROUT_TOKEN_REFRESH_GRACE', 86400),
        'capacity_bytes' => (int) env('GROUT_STATE_CAPACITY_BYTES', 65536),
        'capacity_provenance' => 'grout-host-database',
        'max_event_bytes' => 16384,
    ],

];
