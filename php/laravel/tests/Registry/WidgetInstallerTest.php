<?php

namespace Tests\Registry;

use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\PackageTestCase;
use Tests\Support\TarBuilder;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\WidgetInstaller;

final class WidgetInstallerTest extends PackageTestCase
{
    use InstallsDistributions;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
        $this->useMemoryDisk('mem');
        $this->useMemoryDisk('mem_private');
        config(['webnubs.registry.module_disk' => 'mem', 'webnubs.registry.authoring_disk' => 'mem_private']);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    private function service(): WidgetInstaller
    {
        return $this->app->make(WidgetInstaller::class);
    }

    /** @return array<string, string> */
    private static function distribution(string $version = '1.0.0', string $module = 'export const w = 1;'): array
    {
        return [
            'grout.json' => json_encode(self::descriptor('@acme/w', 'dist/w.js', [
                'elementManifest' => 'custom-elements.json', 'formSchema' => 'form-schema.json',
                'catalogs' => ['en' => 'i18n/en.json'], 'migrations' => 'migrations.js',
            ])),
            'package.json' => json_encode(['name' => '@acme/w', 'version' => $version]),
            'dist/w.js' => $module,
            'custom-elements.json' => self::elementManifest(),
            'form-schema.json' => self::schemaJson(1),
            'i18n/en.json' => '{"a.label":"A"}',
            'migrations.js' => 'export const migrations = [];',
        ];
    }

    private static function tarball(array $files): string
    {
        $tar = TarBuilder::new()->withMetadata(0o644, 501, 20, 499162500)->dir('package/');
        foreach ($files as $path => $bytes) {
            $tar->file("package/{$path}", $bytes);
        }

        return $tar->gz();
    }

    private static function pin(string $gz): string
    {
        return Integrity::ofBytes($gz, HashAlgorithm::Sha512)->toSri();
    }

    private function writeDistribution(array $files): void
    {
        foreach ($files as $path => $bytes) {
            $this->write($path, $bytes);
        }
    }

    #[Test]
    public function a_container_records_its_slot_fields_and_a_leaf_records_none(): void
    {
        $plain = self::distribution();
        $gz = self::tarball($plain);
        $this->service()->installArchiveBytes($gz, self::pin($gz));
        $this->assertNull(InstalledModule::firstWhere('name', '@acme/w')->slot_fields);

        $stepper = self::distribution('2.0.0', 'export const w = 2;');
        $stepper['form-schema.json'] = json_encode(['configVersion' => 2, 'type' => 'object', 'properties' => [
            'steps' => ['type' => 'array', 'x-grout' => ['label' => 'a.label', 'field' => 'repeat'],
                'items' => ['type' => 'object', 'properties' => [
                    'slot' => ['type' => 'string', 'x-grout' => ['label' => 'a.label', 'field' => 'slot']],
                ]]],
        ]]);
        $gz = self::tarball($stepper);
        $this->service()->installArchiveBytes($gz, self::pin($gz));
        $this->assertSame([['pattern' => '/steps/*/slot', 'containers' => true]],
            InstalledModule::where('name', '@acme/w')->where('is_current', true)->first()->slot_fields);
    }

    #[Test]
    public function a_descriptor_with_slot_timing_is_refused_as_an_unknown_member(): void
    {
        $timed = self::distribution();
        $timed['grout.json'] = json_encode(['slotTiming' => 'timeline'] + json_decode($timed['grout.json'], true));
        $gz = self::tarball($timed);
        $this->expectException(\Throwable::class);
        $this->service()->installArchiveBytes($gz, self::pin($gz));
    }

    #[Test]
    public function an_archive_installs_end_to_end_on_a_memory_disk(): void
    {
        $gz = self::tarball(self::distribution());

        $rows = $this->service()->installArchiveBytes($gz, self::pin($gz));

        $this->assertCount(1, $rows);
        $row = InstalledModule::firstWhere('name', '@acme/w');
        $this->assertSame('1.0.0', $row->version);
        $this->assertSame((string) Integrity::ofBytes($gz, HashAlgorithm::Sha512), (string) $row->archive_integrity);
        $this->assertSame('widgets/w.js', $row->path);
        $this->assertSame('dist/w.js', $row->source);
        $this->assertTrue(Storage::disk('mem')->exists('grout/'.$row->served_path));
        $this->assertSame('export const w = 1;', Storage::disk('mem')->get('grout/'.$row->served_path));
        $this->assertSame(1, $row->config_version);
        $this->assertCount(4, $row->files);
        foreach ($row->files as $file) {
            $this->assertTrue(Storage::disk('mem_private')->exists('authoring/'.$file->stored_path), $file->role->value);
        }
        $this->assertSame(['i18n/en.json'], $row->files->where('role', FileRole::Catalog)->pluck('source_path')->all());
    }

    #[Test]
    public function an_archive_installs_from_a_path_on_disk(): void
    {
        $gz = self::tarball(self::distribution());
        $file = "{$this->base}/w-1.0.0.tgz";
        file_put_contents($file, $gz);

        $this->service()->installArchiveFile($file, self::pin($gz));

        $this->assertSame('1.0.0', InstalledModule::firstWhere('name', '@acme/w')->version);
    }

    #[Test]
    public function an_archive_file_over_the_cap_is_refused_before_it_is_read(): void
    {
        $gz = self::tarball(self::distribution());
        $file = "{$this->base}/w.tgz";
        file_put_contents($file, $gz);
        config(['webnubs.registry.max_archive_bytes' => 100]);

        try {
            $this->service()->installArchiveFile($file, self::pin($gz));
            $this->fail('Expected a refusal.');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('w.tgz', $e->getMessage());
            $this->assertStringContainsString('INTEGRITY-012', $e->getMessage());
        }
        $this->assertNothingInstalledRows();
    }

    #[Test]
    public function a_path_that_names_no_file_is_refused_as_unreadable(): void
    {
        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('Could not read');

        $this->service()->installArchiveFile("{$this->base}/missing.tgz", 'sha512-'.str_repeat('0', 128));
    }

    #[Test]
    public function a_path_with_a_scheme_is_refused_before_anything_is_opened(): void
    {
        foreach (['ftp://host/x.tgz', 'phar:///tmp/x.phar/y', 'data://text/plain;base64,AAAA', 'file:///etc/hosts'] as $path) {
            try {
                $this->service()->installArchiveFile($path, 'sha512-'.str_repeat('0', 128));
                $this->fail("Expected {$path} to be refused.");
            } catch (InstallRefused $e) {
                $this->assertStringContainsString('plain file path', $e->getMessage(), $path);
            }
        }
        $this->assertNothingInstalledRows();
    }

    #[Test]
    public function bytes_are_never_read_as_a_server_path(): void
    {
        $e = null;
        try {
            $this->service()->installArchiveBytes('/etc/hosts', 'sha512-'.str_repeat('0', 128));
        } catch (InstallRefused $e) {
        }

        $this->assertNotNull($e);
        $this->assertStringContainsString('INTEGRITY-002', $e->getMessage());
        $this->assertStringNotContainsString(substr(hash('sha512', (string) @file_get_contents('/etc/hosts')), 0, 16), $e->getMessage(), 'the refusal prints no digest of a server file');
    }

    #[Test]
    public function a_wrong_pin_installs_nothing(): void
    {
        $gz = self::tarball(self::distribution());

        try {
            $this->service()->installArchiveBytes($gz, Integrity::ofBytes('other', HashAlgorithm::Sha512)->toSri());
            $this->fail('Expected a refusal.');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('INTEGRITY-002', $e->getMessage());
        }
        $this->assertNothingInstalledRows();
    }

    #[Test]
    public function a_pin_that_is_not_an_integrity_value_is_a_refusal(): void
    {
        $gz = self::tarball(self::distribution());

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('INTEGRITY-014');
        $this->service()->installArchiveBytes($gz, 'not an integrity value');
    }

    #[Test]
    public function an_algorithm_this_host_lacks_is_a_refusal_citing_INTEGRITY_003(): void
    {
        $gz = self::tarball(self::distribution());

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('INTEGRITY-003');
        $this->service()->installArchiveBytes($gz, 'md5-'.base64_encode(md5($gz, true)));
    }

    #[Test]
    public function a_hostile_archive_writes_nothing(): void
    {
        $gz = TarBuilder::new()->file('package/grout.json', '{}')->symlink('package/x', '/etc/passwd')->gz();

        try {
            $this->service()->installArchiveBytes($gz, self::pin($gz));
            $this->fail('Expected a refusal.');
        } catch (InstallRefused) {
        }
        $this->assertNothingInstalledRows();
        $this->assertSame([], Storage::disk('mem')->allFiles());
        $this->assertSame([], Storage::disk('mem_private')->allFiles());
    }

    #[Test]
    public function installing_a_new_version_adds_a_row_and_keeps_the_old_file(): void
    {
        $one = self::tarball(self::distribution('1.0.0'));
        $two = self::tarball(self::distribution('1.1.0', 'export const w = 2;'));
        $service = $this->service();

        $service->installArchiveBytes($one, self::pin($one));
        $first = InstalledModule::firstWhere('name', '@acme/w')->served_path;
        $service->installArchiveBytes($two, self::pin($two));

        $this->assertSame(2, InstalledModule::count());
        $row = InstalledModule::current()->firstWhere('name', '@acme/w');
        $this->assertSame('1.1.0', $row->version);
        $this->assertNotSame($first, $row->served_path);
        $this->assertTrue(Storage::disk('mem')->exists("grout/{$first}"));
        $this->assertTrue(Storage::disk('mem')->exists("grout/{$row->served_path}"));
    }

    #[Test]
    public function a_folder_installs_against_a_manifest_file(): void
    {
        $this->writeDistribution(self::distribution());
        $manifest = "{$this->base}/manifest.json";
        file_put_contents($manifest, json_encode(['modules' => [$this->listedArray()]], JSON_UNESCAPED_SLASHES));

        $rows = $this->service()->installFolder($this->source, $manifest);

        $this->assertCount(1, $rows);
        $this->assertSame('@acme/w', $rows[0]->name);
        $this->assertNull($rows[0]->version);
    }

    #[Test]
    public function a_folder_install_refuses_a_manifest_that_does_not_parse(): void
    {
        $this->writeDistribution(self::distribution());
        $manifest = "{$this->base}/manifest.json";
        file_put_contents($manifest, '{"modules": []}');

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('INTEGRITY-013');
        $this->service()->installFolder($this->source, $manifest);
    }

    #[Test]
    public function a_missing_manifest_file_is_a_refusal(): void
    {
        $this->expectException(InstallRefused::class);
        $this->service()->installFolder($this->source, "{$this->base}/nope.json");
    }

    #[Test]
    public function a_folder_trusts_its_own_grout_json(): void
    {
        $this->writeDistribution(self::distribution());

        $rows = $this->service()->trustFolder($this->source);

        $this->assertSame('@acme/w', $rows[0]->name);
        $this->assertSame('sha256-'.hash('sha256', 'export const w = 1;'), (string) $rows[0]->integrity);
        $this->assertCount(4, $rows[0]->files);
    }

    #[Test]
    public function trusting_a_folder_with_no_grout_json_is_a_refusal_citing_MODULE_033(): void
    {
        $this->write('w.js', 'x');

        $this->expectException(InstallRefused::class);
        $this->expectExceptionMessage('MODULE-033');
        $this->service()->trustFolder($this->source);
    }

    #[Test]
    public function the_installer_is_the_one_in_the_container(): void
    {
        $this->assertInstanceOf(Installer::class, $this->app->make(Installer::class));
    }

    #[Test]
    public function authoring_files_are_found_by_row_identity_and_served_only_when_they_still_hash(): void
    {
        $gz = self::tarball(self::distribution());
        $this->service()->installArchiveBytes($gz, self::pin($gz));
        $row = InstalledModule::firstWhere('name', '@acme/w');
        $files = $this->app->make(AuthoringFiles::class);

        $schema = $files->file($row, FileRole::FormSchema);
        $this->assertNotNull($schema);
        $this->assertSame(self::schemaJson(1), $files->verifiedBytes($schema));
        $this->assertSame('{"a.label":"A"}', $files->verifiedBytes($files->file($row, FileRole::Catalog, 'en')));
        $this->assertNull($files->file($row, FileRole::Catalog, 'fr'));
        $this->assertSame(substr($schema->stored_path, 0, 16), AuthoringFiles::digest($schema));

        Storage::disk('mem_private')->put('authoring/'.$schema->stored_path, 'tampered');
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('does not match its install record');
        $files->verifiedBytes($schema);
    }

    #[Test]
    public function an_authoring_file_that_is_gone_is_not_served(): void
    {
        $gz = self::tarball(self::distribution());
        $this->service()->installArchiveBytes($gz, self::pin($gz));
        $row = InstalledModule::firstWhere('name', '@acme/w');
        $files = $this->app->make(AuthoringFiles::class);
        $schema = $files->file($row, FileRole::FormSchema);

        Storage::disk('mem_private')->delete('authoring/'.$schema->stored_path);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('it is missing');
        $files->verifiedBytes($schema);
    }

    #[Test]
    public function a_row_whose_stored_path_is_not_canonical_is_never_opened(): void
    {
        $gz = self::tarball(self::distribution());
        $this->service()->installArchiveBytes($gz, self::pin($gz));
        $row = InstalledModule::firstWhere('name', '@acme/w');
        $files = $this->app->make(AuthoringFiles::class);
        $schema = $files->file($row, FileRole::FormSchema);
        $schema->stored_path = '../../etc/passwd';

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('not canonical');
        $files->verifiedBytes($schema);
    }

    private function listedArray(): array
    {
        $d = json_decode(self::distribution()['grout.json'], true);
        $pin = fn (string $path) => ['path' => $path, 'integrity' => $this->sri($path)];
        foreach (['module', 'elementManifest', 'formSchema', 'migrations'] as $key) {
            $d[$key] = $pin($d[$key]);
        }
        $d['catalogs']['en'] = $pin($d['catalogs']['en']);

        return $d;
    }

    private function assertNothingInstalledRows(): void
    {
        $this->assertSame(0, InstalledModule::count());
    }
}
