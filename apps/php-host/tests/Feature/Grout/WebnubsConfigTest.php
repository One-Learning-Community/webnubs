<?php

namespace Tests\Feature\Grout;

use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * The host's own settings for webnubs/laravel's widget registry (config/webnubs.php and the two
 * disks in config/filesystems.php), untouched by any test's temp roots. They are what keeps the
 * on-disk layout the host has always had: modules at `public/grout/widgets/<hex16>/<file>`,
 * authoring files at `storage/app/grout/authoring/<hex16>/<name>`.
 */
class WebnubsConfigTest extends TestCase
{
    #[Test]
    public function modules_are_served_from_public_grout_widgets(): void
    {
        $registry = config('webnubs.registry');

        $this->assertSame('grout_public', $registry['module_disk']);
        $this->assertSame(public_path(), config('filesystems.disks.grout_public.root'));
        $this->assertSame(config('grout.public_path'), $registry['module_prefix']);
        $this->assertSame('widgets', $registry['widgets_dir']);
    }

    #[Test]
    public function authoring_files_are_private_under_storage_app_grout_authoring(): void
    {
        $registry = config('webnubs.registry');

        $this->assertSame('grout_authoring', $registry['authoring_disk']);
        $this->assertSame(storage_path('app/grout/authoring'), config('filesystems.disks.grout_authoring.root'));
        $this->assertSame('', $registry['authoring_prefix']);
    }

    #[Test]
    public function staging_is_outside_the_web_root_on_the_same_filesystem(): void
    {
        $staging = config('webnubs.registry.staging');

        $this->assertSame(storage_path('app/grout/install-incoming'), $staging);
        $this->assertStringStartsNotWith(public_path(), $staging);
    }
}
