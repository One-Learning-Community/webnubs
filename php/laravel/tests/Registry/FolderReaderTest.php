<?php

namespace Tests\Registry;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\FolderReader;
use WebNubs\Laravel\Registry\InstallRefused;

/**
 * What the folder reader reads and what it refuses to read. It hashes nothing: the installer
 * verifies what it returns.
 */
final class FolderReaderTest extends PackageTestCase
{
    use InstallsDistributions;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    private function descriptorOf(array $extra = [], string $module = 'w.js'): Descriptor
    {
        return new Descriptor(
            1, '@acme/w', 'W', $module,
            $extra['elementManifest'] ?? null, $extra['formSchema'] ?? null,
            $extra['catalogs'] ?? [], $extra['migrations'] ?? null, [],
        );
    }

    #[Test]
    public function it_reads_the_module_and_every_file_once_with_the_integrity_the_manifest_pins(): void
    {
        $this->write('dist/w.js', 'export const w = 1;');
        $this->write('custom-elements.json', self::elementManifest());
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('i18n/en.json', '{"a":"A"}');
        $this->write('migrations.js', 'export const migrations = [];');

        $distribution = FolderReader::read($this->source, $this->listed([self::descriptor('@acme/w', 'dist/w.js', [
            'elementManifest' => 'custom-elements.json', 'formSchema' => 'form-schema.json',
            'catalogs' => ['en' => 'i18n/en.json'], 'migrations' => 'migrations.js',
        ])]));

        $this->assertCount(1, $distribution->modules);
        $module = $distribution->modules[0];
        $this->assertSame('@acme/w', $module->descriptor->name);
        $this->assertSame('export const w = 1;', $module->moduleBytes);
        $this->assertSame($this->sri('dist/w.js'), (string) $module->moduleIntegrity);
        $this->assertSame($this->source, $module->sourceLabel);
        $this->assertNull($module->archiveIntegrity);
        $this->assertNull($module->version);
        $this->assertSame(
            [
                [FileRole::ElementManifest, '', 'custom-elements.json', self::elementManifest()],
                [FileRole::FormSchema, '', 'form-schema.json', self::schemaJson(1)],
                [FileRole::Catalog, 'en', 'i18n/en.json', '{"a":"A"}'],
                [FileRole::Migrations, '', 'migrations.js', 'export const migrations = [];'],
            ],
            array_map(fn ($f) => [$f->role, $f->locale, $f->path, $f->bytes], $module->files),
        );
        $this->assertSame($this->sri('i18n/en.json'), (string) $module->files[2]->integrity);
    }

    #[Test]
    public function it_does_not_check_the_hash_that_is_the_installers_job(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $wrong = 'sha256-'.hash('sha256', 'not these bytes');

        $distribution = FolderReader::read($this->source, $this->listed([self::descriptor()], ['w.js' => $wrong]));

        $this->assertSame($wrong, (string) $distribution->modules[0]->moduleIntegrity);
        $this->assertSame('export const w = 1;', $distribution->modules[0]->moduleBytes);
    }

    #[Test]
    public function trusting_a_folder_reads_it_with_no_integrity_on_anything(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $this->write('form-schema.json', self::schemaJson(1));

        $distribution = FolderReader::trust($this->source, $this->descriptorOf(['formSchema' => 'form-schema.json']));

        $module = $distribution->modules[0];
        $this->assertNull($module->moduleIntegrity);
        $this->assertNull($module->files[0]->integrity);
        $this->assertSame(self::schemaJson(1), $module->files[0]->bytes);
    }

    #[Test]
    public function a_trailing_slash_on_the_folder_changes_nothing(): void
    {
        $this->write('w.js', 'export const w = 1;');

        $distribution = FolderReader::trust("{$this->source}/", $this->descriptorOf());

        $this->assertSame($this->source, $distribution->modules[0]->sourceLabel);
        $this->assertSame('export const w = 1;', $distribution->modules[0]->moduleBytes);
    }

    /** @return array<string, array{string}> paths the resolver refuses, as a form schema's path */
    public static function unsafePaths(): array
    {
        return [
            'parent segment' => ['../x.json'],
            'absolute' => ['/etc/x.json'],
            'empty segment' => ['a//b.json'],
            'dot-leading' => ['.hidden.json'],
            'dot segment' => ['./x.json'],
            'backslash' => ['a\\b.json'],
            'NUL' => ["a\0b.json"],
            'script for a JSON role' => ['x.js'],
            'empty' => [''],
        ];
    }

    #[Test]
    #[DataProvider('unsafePaths')]
    public function an_unsafe_file_path_is_refused_naming_it(string $path): void
    {
        $this->write('w.js', 'export const w = 1;');

        try {
            FolderReader::trust($this->source, $this->descriptorOf(['formSchema' => $path]));
            $this->fail('expected a refusal');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString(json_encode($path, JSON_UNESCAPED_SLASHES), $e->getMessage());
        }
    }

    #[Test]
    public function a_json_file_for_the_migrations_role_is_refused(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $this->write('m.json', '{}');

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('must be a .js file');
        FolderReader::trust($this->source, $this->descriptorOf(['migrations' => 'm.json']));
    }

    #[Test]
    public function a_module_path_outside_the_folder_is_refused(): void
    {
        $this->write('w.js', 'export const w = 1;', $this->base);

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('"../w.js"');
        FolderReader::trust($this->source, $this->descriptorOf(module: '../w.js'));
    }

    #[Test]
    public function a_symlinked_file_is_refused(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $this->write('outside.json', self::schemaJson(1), $this->base);
        symlink("{$this->base}/outside.json", "{$this->source}/link.json");

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('"link.json"');
        FolderReader::trust($this->source, $this->descriptorOf(['formSchema' => 'link.json']));
    }

    #[Test]
    public function a_symlinked_directory_escaping_the_folder_is_refused(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $this->write('outside/x.json', self::schemaJson(1), $this->base);
        symlink("{$this->base}/outside", "{$this->source}/sub");

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('"sub/x.json"');
        FolderReader::trust($this->source, $this->descriptorOf(['formSchema' => 'sub/x.json']));
    }

    #[Test]
    public function a_file_that_is_not_there_is_refused_naming_where_it_looked(): void
    {
        $this->write('w.js', 'export const w = 1;');

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('there is no file at');
        FolderReader::trust($this->source, $this->descriptorOf(['formSchema' => 'form-schema.json']));
    }

    #[Test]
    public function a_json_file_over_the_cap_is_refused_before_it_is_read_or_hashed(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $this->write('en.json', '{"a":"'.str_repeat('x', FolderReader::MAX_JSON_BYTES).'"}');

        try {
            FolderReader::read($this->source, $this->listed(
                [self::descriptor('@acme/w', 'w.js', ['catalogs' => ['en' => 'en.json']])],
                ['en.json' => 'sha256-'.hash('sha256', 'not these bytes')],
            ));
            $this->fail('expected a refusal');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString((string) FolderReader::MAX_JSON_BYTES, $e->getMessage());
            $this->assertStringNotContainsString('mismatch', $e->getMessage());
        }
    }

    #[Test]
    public function a_file_exactly_at_the_cap_is_read(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $body = str_repeat('x', FolderReader::MAX_JSON_BYTES - 8);
        $this->write('en.json', '{"a":"'.$body.'"}');

        $distribution = FolderReader::trust($this->source, $this->descriptorOf(['catalogs' => ['en' => 'en.json']]));

        $this->assertSame(FolderReader::MAX_JSON_BYTES, strlen($distribution->modules[0]->files[0]->bytes));
    }

    #[Test]
    public function a_missing_folder_is_refused(): void
    {
        $this->expectException(InstallRefused::class);
        FolderReader::trust("{$this->base}/nope", $this->descriptorOf());
    }

    #[Test]
    public function integrity_is_taken_by_path_so_each_file_gets_its_own(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $this->write('a.json', '{"a":"A"}');
        $this->write('b.json', '{"a":"B"}');

        $m = FolderReader::read($this->source, $this->listed([
            self::descriptor('@acme/w', 'w.js', ['catalogs' => ['en' => 'a.json', 'fr' => 'b.json']]),
        ]))->modules[0];

        $this->assertInstanceOf(Integrity::class, $m->files[0]->integrity);
        $this->assertSame(hash('sha256', '{"a":"A"}'), $m->files[0]->integrity->digest);
        $this->assertSame(hash('sha256', '{"a":"B"}'), $m->files[1]->integrity->digest);
    }
}
