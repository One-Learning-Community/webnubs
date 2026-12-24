<?php

namespace Tests\Console;

use Illuminate\Support\Facades\Artisan;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use Tests\Registry\InstallsDistributions;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Distribution\ListedManifest;
use WebNubs\Laravel\Registry\Models\InstalledModule;

final class ManifestCommandTest extends PackageTestCase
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

    private function trustInstall(string $name = '@acme/w', string $module = 'dist/w.js', string $bytes = 'export const w = 1;'): void
    {
        $this->write($module, $bytes);
        $this->write('grout.json', json_encode(self::descriptor($name, $module, [
            'elementManifest' => 'custom-elements.json', 'formSchema' => 'form-schema.json',
            'catalogs' => ['en' => 'i18n/en.json', 'pt-BR' => 'i18n/pt-BR.json'], 'migrations' => 'migrations.js', 'externals' => ['lit'],
            'authoring' => ['module' => 'dist/w-authoring.js', 'elements' => ['acme-spot-field']],
        ])));
        $this->write('custom-elements.json', self::elementManifest());
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('i18n/en.json', '{"a.label":"A"}');
        $this->write('i18n/pt-BR.json', '{"a.label":"B"}');
        $this->write('migrations.js', 'export const migrations = [];');
        $this->write('dist/w-authoring.js', 'export const customFields = {};');

        $this->artisan('webnubs:install', ['from' => $this->source, '--trust-on-first-install' => true])->assertSuccessful();
    }

    private function printed(array $arguments = []): string
    {
        $this->assertSame(0, Artisan::call('webnubs:manifest', $arguments));

        return Artisan::output();
    }

    #[Test]
    public function it_prints_current_versions_only(): void
    {
        $this->trustInstall(bytes: 'export const w = 1;');
        $this->trustInstall(bytes: 'export const w = 2;');

        $listed = json_decode($this->printed(), true);

        $this->assertCount(1, $listed['modules']);
        $this->assertSame('sha256-'.base64_encode(hash('sha256', 'export const w = 2;', true)), $listed['modules'][0]['module']['integrity']);
    }

    #[Test]
    public function it_prints_the_listed_form_with_sri_base64_integrity(): void
    {
        $this->trustInstall();

        $listed = json_decode($this->printed(), true);
        $entry = $listed['modules'][0];

        $this->assertSame(1, $entry['descriptorVersion']);
        $this->assertSame('@acme/w', $entry['name']);
        $this->assertSame(['lit'], $entry['externals']);
        $this->assertSame('dist/w.js', $entry['module']['path']);
        $this->assertSame(Integrity::ofBytes('export const w = 1;')->toSri(), $entry['module']['integrity']);
        $this->assertSame('custom-elements.json', $entry['elementManifest']['path']);
        $this->assertSame('form-schema.json', $entry['formSchema']['path']);
        $this->assertSame('i18n/en.json', $entry['catalogs']['en']['path']);
        $this->assertSame('i18n/pt-BR.json', $entry['catalogs']['pt-BR']['path']);
        $this->assertSame('migrations.js', $entry['migrations']['path']);
        $this->assertMatchesRegularExpression('#^sha256-[A-Za-z0-9+/]{43}=$#', $entry['module']['integrity']);
    }

    #[Test]
    public function it_prints_the_authoring_module_and_its_elements(): void
    {
        $this->trustInstall();

        $entry = json_decode($this->printed(), true)['modules'][0];

        $this->assertSame('dist/w-authoring.js', $entry['authoring']['module']['path']);
        $this->assertStringStartsWith('sha', $entry['authoring']['module']['integrity']);
        $this->assertSame(['acme-spot-field'], $entry['authoring']['elements']);
    }

    #[Test]
    public function the_output_parses_as_a_listed_manifest(): void
    {
        $this->trustInstall();

        $this->assertCount(1, ListedManifest::fromJson($this->printed())->entries);
    }

    #[Test]
    public function the_output_reinstalls_from_the_same_folder_and_prints_verified(): void
    {
        $this->trustInstall();
        $file = "{$this->base}/manifest.json";
        file_put_contents($file, $this->printed());

        $this->artisan('webnubs:install', ['from' => $this->source, '--manifest' => $file])
            ->expectsOutputToContain('verified')
            ->expectsOutputToContain('1 module(s) and 6 file(s) installed.')
            ->assertSuccessful();
    }

    #[Test]
    public function naming_a_path_prints_only_that_module(): void
    {
        $this->trustInstall();
        $other = InstalledModule::create([
            'name' => '@acme/other', 'disk' => 'wn', 'path' => 'widgets/other.js', 'integrity' => 'sha256-'.str_repeat('a', 64), 'title' => 'O', 'externals' => [],
        ]);

        $all = json_decode($this->printed(), true)['modules'];
        $one = json_decode($this->printed(['paths' => ['widgets/w.js']]), true)['modules'];

        $this->assertCount(2, $all);
        $this->assertSame(['@acme/w'], array_column($one, 'name'));
        $this->assertSame('other.js', array_values(array_filter($all, fn ($m) => $m['name'] === '@acme/other'))[0]['module']['path']);
        $this->assertNotNull($other->id);
    }

    #[Test]
    public function a_path_that_is_not_installed_fails_and_prints_no_manifest(): void
    {
        $this->trustInstall();

        $this->assertSame(1, Artisan::call('webnubs:manifest', ['paths' => ['widgets/missing.js']]));
        $this->assertStringContainsString('Not installed: "widgets/missing.js"', Artisan::output());
        $this->assertStringNotContainsString('"modules"', Artisan::output());
    }
}
