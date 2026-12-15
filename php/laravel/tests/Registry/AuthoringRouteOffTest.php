<?php

namespace Tests\Registry;

use LogicException;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/** The authoring route is opt-in. */
final class AuthoringRouteOffTest extends PackageTestCase
{
    #[Test]
    public function the_route_does_not_exist_unless_enabled(): void
    {
        $this->get('/webnubs/authoring/1/form-schema/-/0123456789abcdef')->assertNotFound();
        $this->assertFalse(\Illuminate\Support\Facades\Route::has('webnubs.authoring.file'));
    }

    #[Test]
    public function asking_for_a_url_with_the_route_off_says_how_to_turn_it_on(): void
    {
        $row = new InstalledModuleFile(['installed_module_id' => 1, 'role' => 'form-schema', 'locale' => '', 'stored_path' => '0123456789abcdef/form-schema.json']);

        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('webnubs.authoring.routes');
        $this->app->make(AuthoringFiles::class)->url($row);
    }
}
