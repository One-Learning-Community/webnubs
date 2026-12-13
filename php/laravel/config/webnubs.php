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
];
