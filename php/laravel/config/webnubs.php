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

        // Installing from a registry: the most metadata one lookup may return, and the seconds a
        // request may take to connect and to finish.
        'max_metadata_bytes' => 5 * 1024 * 1024,
        'http_timeout' => 30,
        'http_connect_timeout' => 5,
    ],

    // The registries widgets are installed from by name and version. A scope maps to its own
    // registry, as `.npmrc` maps `@scope:registry`; anything else uses `default`. A token is sent
    // only to its own registry's origin. `tarball_hosts` lists hosts, besides the registry's own,
    // that its tarballs may be served from. A registry must be https, or http on this machine.
    'sources' => [
        'default' => ['url' => 'https://registry.npmjs.org', 'token' => null, 'tarball_hosts' => []],
        'scopes' => [
            // '@acme' => ['url' => 'https://npm.acme.example', 'token' => env('ACME_NPM_TOKEN'), 'tarball_hosts' => []],
        ],
    ],

    // The editor's files (form schema, catalogs, migrations) on the page's own origin.
    'authoring' => [
        'routes' => false,                    // register the authoring-file route
        'prefix' => 'webnubs/authoring',      // URL prefix: <prefix>/<module id>/<role>/<locale or ->/<digest>
        'middleware' => ['web'],              // add the host's authentication here; the package adds none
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
        'frame_sources' => [],                // origins a widget may frame on an inline page, e.g. the video widget's https://www.youtube-nocookie.com
        'asset_sources' => [],                // origins, besides this app's own, that content's images, recordings and videos may load from
        'token_ttl' => 7200,
        'token_refresh_grace' => 86400,
        'capacity_bytes' => 65536,            // >= 4096 (STATE-010) or construction throws
        'capacity_provenance' => 'webnubs-laravel-database',
        'max_event_bytes' => 16384,
    ],
];
