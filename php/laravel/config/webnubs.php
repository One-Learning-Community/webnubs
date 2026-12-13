<?php

return [
    'registry' => [
        // Where installed widget modules are served from, and the folder they sit in.
        'module_disk' => 'public',
        'module_prefix' => 'grout',
        'widgets_dir' => 'widgets',

        // Where a widget's authoring files (element manifest, form schema, catalogs) are kept. Private.
        'authoring_disk' => 'local',
        'authoring_prefix' => 'webnubs/authoring',

        // Where a local placement stages bytes before hard-linking them into place. An archive is
        // read in memory and never waits here.
        'staging' => storage_path('app/webnubs/install-incoming'),

        // Size limits on an archive and on each file inside it, in bytes.
        'max_archive_bytes' => 10 * 1024 * 1024,
        'max_entry_bytes' => 5 * 1024 * 1024,
    ],

    'delivery' => [
        'routes' => false,                    // register the default routes
        'prefix' => 'webnubs',                // URL prefix and route-name prefix (`webnubs.state.show`)
        'bearer_middleware' => [],            // added to the bearer routes, before the package's bearer middleware
        'refresh_middleware' => ['web'],      // the token refresh route (session + CSRF)
        'frame_middleware' => ['web'],        // the frame document route, before the frame policy header; add auth here
        'assets_url' => null,                 // base URL of the registry's public disk; null = that disk's url(module_prefix)
        'runtime_dir' => 'runtime',           // <module_prefix>/runtime/<build>/
        'player_dir' => 'player',             // <module_prefix>/player/<build>/
        'isolation' => 'inline',              // 'inline' | 'frame'
        'token_ttl' => 7200,
        'token_refresh_grace' => 86400,
        'capacity_bytes' => 65536,            // >= 4096 (STATE-010) or construction throws
        'capacity_provenance' => 'webnubs-laravel-database',
        'max_event_bytes' => 16384,
    ],
];
