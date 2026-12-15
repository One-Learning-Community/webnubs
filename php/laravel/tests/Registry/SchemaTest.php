<?php

namespace Tests\Registry;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Schema;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\Models\InstalledModule;

class SchemaTest extends PackageTestCase
{
    /** @return array<string, mixed> */
    private function row(array $over = []): array
    {
        return $over + [
            'name' => '@acme/widget',
            'disk' => 'public',
            'path' => 'widgets/acme.js',
            'integrity' => 'sha256-'.hash('sha256', 'x'),
            'title' => 'Acme',
            'externals' => ['lit'],
        ];
    }

    #[Test]
    public function the_module_table_has_its_columns(): void
    {
        $columns = Schema::getColumnListing('webnubs_installed_modules');

        foreach (['id', 'name', 'disk', 'path', 'source', 'served_path', 'integrity', 'archive_integrity', 'version',
            'title', 'externals', 'config_version', 'custom_field_tags', 'tokens', 'created_at', 'updated_at'] as $c) {
            $this->assertContains($c, $columns);
        }
    }

    #[Test]
    public function the_file_table_has_its_columns(): void
    {
        $columns = Schema::getColumnListing('webnubs_installed_module_files');

        foreach (['id', 'installed_module_id', 'role', 'locale', 'integrity', 'stored_path', 'source_path'] as $c) {
            $this->assertContains($c, $columns);
        }
    }

    #[Test]
    public function a_second_row_with_the_same_name_is_refused(): void
    {
        InstalledModule::create($this->row());

        $this->expectException(UniqueConstraintViolationException::class);
        InstalledModule::create($this->row(['path' => 'widgets/other.js']));
    }

    #[Test]
    public function two_versions_of_a_module_may_share_a_path(): void
    {
        // One current row per path is the installer's rule (ModuleVersionsInstallTest), not an index's:
        // a superseded version keeps the path it was installed at.
        InstalledModule::create($this->row());
        InstalledModule::create($this->row(['integrity' => 'sha256-'.hash('sha256', 'y'), 'is_current' => false]));

        $this->assertSame(2, InstalledModule::where('path', 'widgets/acme.js')->count());
    }

    #[Test]
    public function the_config_carries_its_defaults(): void
    {
        $this->assertSame('public', config('webnubs.registry.module_disk'));
        $this->assertSame('grout', config('webnubs.registry.module_prefix'));
        $this->assertSame(10 * 1024 * 1024, config('webnubs.registry.max_archive_bytes'));
        $this->assertSame(5 * 1024 * 1024, config('webnubs.registry.max_entry_bytes'));
    }
}
