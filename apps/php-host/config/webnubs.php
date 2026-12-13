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

];
