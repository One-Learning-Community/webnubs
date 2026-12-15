<?php

namespace Tests\Console;

use Illuminate\Support\Facades\Artisan;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use Tests\Registry\InstallsDistributions;
use Tests\Support\TarBuilder;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Models\InstalledModule;

final class InstallCommandTest extends PackageTestCase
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

    /** A folder with a grout.json and every kind of file. */
    private function distribution(): void
    {
        $this->write('grout.json', json_encode(self::descriptor('@acme/w', 'dist/w.js', [
            'elementManifest' => 'custom-elements.json', 'formSchema' => 'form-schema.json',
            'catalogs' => ['en' => 'i18n/en.json'], 'migrations' => 'migrations.js',
        ])));
        $this->write('dist/w.js', 'export const w = 1;');
        $this->write('custom-elements.json', self::elementManifest());
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('i18n/en.json', '{"a.label":"A"}');
        $this->write('migrations.js', 'export const migrations = [];');
    }

    private function manifestFile(): string
    {
        $d = json_decode(file_get_contents("{$this->source}/grout.json"), true);
        $pin = fn (string $path) => ['path' => $path, 'integrity' => $this->sri($path)];
        foreach (['module', 'elementManifest', 'formSchema', 'migrations'] as $key) {
            $d[$key] = $pin($d[$key]);
        }
        $d['catalogs']['en'] = $pin($d['catalogs']['en']);
        $file = "{$this->base}/manifest.json";
        file_put_contents($file, json_encode(['modules' => [$d]], JSON_UNESCAPED_SLASHES));

        return $file;
    }

    private function archive(array $extra = []): array
    {
        $this->distribution();
        $tar = TarBuilder::new()->dir('package/');
        foreach (['grout.json', 'dist/w.js', 'custom-elements.json', 'form-schema.json', 'i18n/en.json', 'migrations.js'] as $path) {
            $tar->file("package/{$path}", file_get_contents("{$this->source}/{$path}"));
        }
        $tar->file('package/package.json', '{"version":"2.0.0"}');
        $gz = $tar->gz();
        $file = "{$this->base}/w.tgz";
        file_put_contents($file, $gz);

        return [$file, Integrity::ofBytes($gz, HashAlgorithm::Sha512)->toSri()];
    }

    #[Test]
    public function it_refuses_to_run_without_a_manifest_or_an_explicit_trust_flag(): void
    {
        $this->distribution();

        $this->artisan('webnubs:install', ['from' => $this->source])
            ->expectsOutputToContain('--trust-on-first-install')
            ->assertFailed();

        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function it_refuses_a_folder_that_is_not_there(): void
    {
        $this->artisan('webnubs:install', ['from' => "{$this->base}/nope", '--trust-on-first-install' => true])
            ->expectsOutputToContain('No directory')
            ->assertFailed();
    }

    #[Test]
    public function a_manifest_install_reports_every_file_as_verified(): void
    {
        $this->distribution();

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $this->manifestFile()])
            ->expectsOutputToContain('verified')
            ->expectsOutputToContain('1 module(s) and 4 file(s) installed.')
            ->assertSuccessful();

        $row = InstalledModule::firstWhere('name', '@acme/w');
        $this->assertSame('sha256-'.hash('sha256', 'export const w = 1;'), (string) $row->integrity);
    }

    #[Test]
    public function installing_new_bytes_says_the_earlier_version_is_kept(): void
    {
        $this->distribution();
        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $this->manifestFile()])
            ->doesntExpectOutputToContain('earlier version')
            ->assertSuccessful();

        $this->write('dist/w.js', 'export const w = 2;');
        $this->artisan('webnubs:install', ['from' => $this->source, '--trust-on-first-install' => true])
            ->expectsOutputToContain('keeping 1 earlier version')
            ->assertSuccessful();

        $this->assertSame(2, InstalledModule::where('name', '@acme/w')->count());
    }

    #[Test]
    public function a_manifest_whose_pin_is_wrong_is_refused_and_nothing_is_installed(): void
    {
        $this->distribution();
        $manifest = $this->manifestFile();
        file_put_contents($manifest, str_replace($this->sri('dist/w.js'), 'sha256-'.str_repeat('0', 64), file_get_contents($manifest)));

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $manifest])
            ->expectsOutputToContain('REFUSED')
            ->expectsOutputToContain('Nothing was installed.')
            ->assertFailed();

        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_listed_manifest_that_does_not_parse_is_refused_with_its_lines(): void
    {
        $this->distribution();
        $manifest = "{$this->base}/m.json";
        file_put_contents($manifest, '{"modules":[{"name":"x"}]}');

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $manifest])
            ->expectsOutputToContain('REFUSED')
            ->assertFailed();
    }

    #[Test]
    public function trusting_a_folder_with_a_grout_json_records_digests_and_says_so(): void
    {
        $this->distribution();

        $this->artisan('webnubs:install', ['from' => $this->source, '--trust-on-first-install' => true])
            ->expectsOutputToContain('RECORDED, not CHECKED')
            ->expectsOutputToContain('recorded')
            ->expectsOutputToContain('1 module(s) and 4 file(s) installed.')
            ->assertSuccessful();

        $this->assertSame(1, InstalledModule::count());
    }

    #[Test]
    public function trusting_a_folder_with_no_grout_json_takes_the_name_title_and_flags(): void
    {
        $this->write('w.js', 'export const w = 1;');
        $this->write('custom-elements.json', self::elementManifest());
        $this->write('schema/form-schema.json', self::schemaJson(2));
        $this->write('i18n/en.json', '{"a.label":"A"}');
        $this->write('i18n/pt-BR.json', '{"a.label":"A"}');
        $this->write('migrations.js', 'export const migrations = [];');

        $this->artisan('webnubs:install', [
            'from' => $this->source, '--trust-on-first-install' => true,
            '--name' => '@acme/w', '--title' => 'W',
            '--module' => 'w.js', '--elements' => 'custom-elements.json', '--schema' => 'schema/form-schema.json',
            '--i18n' => 'i18n', '--migrations' => 'migrations.js',
        ])->expectsOutputToContain('1 module(s) and 5 file(s) installed.')->assertSuccessful();

        $row = InstalledModule::firstWhere('name', '@acme/w');
        $this->assertSame('W', $row->title);
        $this->assertSame(2, $row->config_version);
        $this->assertSame(['en', 'pt-BR'], $row->files()->where('role', 'catalog')->orderBy('locale')->pluck('locale')->all());
    }

    #[Test]
    public function the_single_js_file_is_the_module_when_no_flag_names_one(): void
    {
        $this->write('w.js', 'export const w = 1;');

        $this->artisan('webnubs:install', [
            'from' => $this->source, '--trust-on-first-install' => true, '--name' => '@acme/w', '--title' => 'W',
        ])->assertSuccessful();

        $this->assertSame('widgets/w.js', InstalledModule::firstWhere('name', '@acme/w')->path);
    }

    #[Test]
    public function the_flags_need_a_name_and_a_title(): void
    {
        $this->write('w.js', 'x');

        $this->artisan('webnubs:install', ['from' => $this->source, '--trust-on-first-install' => true])
            ->expectsOutputToContain('--name')
            ->assertFailed();
        $this->artisan('webnubs:install', ['from' => $this->source, '--trust-on-first-install' => true, '--name' => '@acme/w'])
            ->expectsOutputToContain('--title')
            ->assertFailed();

        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function a_layout_flag_with_a_manifest_is_refused(): void
    {
        $this->distribution();

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $this->manifestFile(), '--module' => 'dist/w.js'])
            ->expectsOutputToContain('REFUSED')
            ->expectsOutputToContain('Nothing was installed.')
            ->assertFailed();
    }

    #[Test]
    public function a_layout_flag_beside_a_grout_json_is_refused(): void
    {
        $this->distribution();

        $this->artisan('webnubs:install', ['from' => $this->source, '--trust-on-first-install' => true, '--schema' => 'form-schema.json'])
            ->expectsOutputToContain('REFUSED')
            ->assertFailed();
    }

    #[Test]
    public function an_archive_installs_with_its_pin_and_reports_verified(): void
    {
        [$file, $pin] = $this->archive();

        $this->artisan('webnubs:install', ['--archive' => $file, '--integrity' => $pin])
            ->expectsOutputToContain('verified')
            ->expectsOutputToContain('1 module(s) and 4 file(s) installed.')
            ->assertSuccessful();

        $row = InstalledModule::firstWhere('name', '@acme/w');
        $this->assertSame('2.0.0', $row->version);
        $this->assertNotNull($row->archive_integrity);
    }

    #[Test]
    public function the_integrity_command_prints_the_pin_an_archive_installs_with(): void
    {
        [$file] = $this->archive();

        Artisan::call('webnubs:integrity', ['file' => $file]);
        $printed = trim(Artisan::output());

        $this->artisan('webnubs:install', ['--archive' => $file, '--integrity' => $printed])->assertSuccessful();
        $this->assertSame(1, InstalledModule::where('name', '@acme/w')->count());
    }

    #[Test]
    public function an_archive_needs_its_integrity(): void
    {
        [$file] = $this->archive();

        $this->artisan('webnubs:install', ['--archive' => $file])
            ->expectsOutputToContain('--integrity')
            ->assertFailed();
    }

    #[Test]
    public function an_archive_that_is_not_there_is_refused(): void
    {
        $this->artisan('webnubs:install', ['--archive' => "{$this->base}/nope.tgz", '--integrity' => 'sha512-'.str_repeat('0', 128)])
            ->expectsOutputToContain('No file')
            ->assertFailed();
    }

    #[Test]
    public function an_archive_with_the_wrong_pin_is_refused(): void
    {
        [$file] = $this->archive();

        $this->artisan('webnubs:install', ['--archive' => $file, '--integrity' => Integrity::ofBytes('x', HashAlgorithm::Sha512)->toSri()])
            ->expectsOutputToContain('REFUSED')
            ->expectsOutputToContain('INTEGRITY-002')
            ->expectsOutputToContain('Nothing was installed.')
            ->assertFailed();

        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function an_archive_does_not_mix_with_a_folder_or_trust(): void
    {
        [$file, $pin] = $this->archive();

        $this->artisan('webnubs:install', ['from' => $this->source, '--archive' => $file, '--integrity' => $pin])->assertFailed();
        $this->artisan('webnubs:install', ['--archive' => $file, '--integrity' => $pin, '--trust-on-first-install' => true])->assertFailed();
        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function it_asks_for_a_folder_or_an_archive(): void
    {
        $this->artisan('webnubs:install')->assertFailed();
    }
}
