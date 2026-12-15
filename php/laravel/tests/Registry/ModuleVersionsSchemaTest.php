<?php

namespace Tests\Registry;

use Illuminate\Database\UniqueConstraintViolationException;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Models\InstalledModule;

class ModuleVersionsSchemaTest extends PackageTestCase
{
    /** @return array<string, mixed> */
    private function row(string $bytes = 'one', array $over = []): array
    {
        return $over + [
            'name' => '@acme/widget',
            'disk' => 'public',
            'path' => 'widgets/acme.js',
            'integrity' => 'sha256-'.hash('sha256', $bytes),
            'title' => 'Acme',
            'externals' => ['lit'],
        ];
    }

    #[Test]
    public function a_new_row_is_current_by_default(): void
    {
        $this->assertTrue(InstalledModule::create($this->row())->fresh()->is_current);
    }

    #[Test]
    public function current_returns_only_current_rows(): void
    {
        InstalledModule::create($this->row('one', ['is_current' => false]));
        $now = InstalledModule::create($this->row('two'));

        $this->assertSame([$now->id], InstalledModule::current()->pluck('id')->all());
    }

    #[Test]
    public function two_versions_of_one_name_can_exist_and_share_a_path(): void
    {
        InstalledModule::create($this->row('one', ['is_current' => false]));
        InstalledModule::create($this->row('two'));

        $this->assertSame(2, InstalledModule::where('name', '@acme/widget')->count());
    }

    #[Test]
    public function the_same_name_and_integrity_cannot_exist_twice(): void
    {
        InstalledModule::create($this->row('one'));

        $this->expectException(UniqueConstraintViolationException::class);
        InstalledModule::create($this->row('one', ['path' => 'widgets/other.js']));
    }

    #[Test]
    public function find_by_integrity_matches_every_spelling_of_one_digest(): void
    {
        $row = InstalledModule::create($this->row('one'));
        $digest = Integrity::parse((string) $row->integrity);
        $hex = hash('sha256', 'one');
        $base64 = 'sha256-'.base64_encode(hex2bin($hex));

        $this->assertSame($row->id, InstalledModule::findByIntegrity($digest)?->id);
        $this->assertSame($row->id, InstalledModule::findByIntegrity($base64)?->id);
        $this->assertSame($row->id, InstalledModule::findByIntegrity('sha256-'.$hex)?->id);
        $this->assertNull(InstalledModule::findByIntegrity('sha256-'.hash('sha256', 'other')));
    }

    #[Test]
    public function find_by_integrity_finds_a_superseded_row_too(): void
    {
        $old = InstalledModule::create($this->row('one', ['is_current' => false]));

        $this->assertSame($old->id, InstalledModule::findByIntegrity((string) $old->integrity)?->id);
    }

    #[Test]
    public function find_by_integrity_returns_null_for_something_that_is_not_a_digest(): void
    {
        $this->assertNull(InstalledModule::findByIntegrity('not a digest'));
    }
}
