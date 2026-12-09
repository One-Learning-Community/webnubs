<?php

namespace Tests\Feature\Grout;

use App\Grout\Installer\Manifest;
use App\Grout\Installer\ModuleInstaller;
use App\Grout\Integrity\Integrity;
use App\Models\InstalledModule;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * The webnubs-estimate nub ships a publisher manifest beside its module. These
 * tests read the real nub directory as the install source and install into a
 * temp public root; the nub directory is only ever read.
 */
class WebnubsEstimateManifestTest extends TestCase
{
    use RefreshDatabase;

    private string $base;

    private string $publicRoot;

    protected function setUp(): void
    {
        parent::setUp();

        $this->base = sys_get_temp_dir().'/grout-webnubs-estimate-'.bin2hex(random_bytes(4));
        $this->publicRoot = "{$this->base}/public";
        File::ensureDirectoryExists($this->base);

        $this->app->bind(ModuleInstaller::class, fn () => new ModuleInstaller($this->publicRoot, 'widgets', "{$this->base}/staging"));
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->base);

        parent::tearDown();
    }

    #[Test]
    public function the_publisher_manifest_pins_the_committed_module(): void
    {
        $manifest = Manifest::fromFile(base_path('nubs/webnubs-estimate/manifest.json'));

        $this->assertCount(1, $manifest->entries);
        $entry = $manifest->entries[0];
        $this->assertSame('widgets/webnubs-estimate.js', $entry->path);
        $this->assertSame('Numeric estimate', $entry->title);
        $this->assertSame(
            (string) Integrity::ofFile(base_path('nubs/webnubs-estimate/webnubs-estimate.js'), $entry->integrity->algorithm),
            (string) $entry->integrity,
            'webnubs-estimate.js changed without re-pinning nubs/webnubs-estimate/manifest.json. '
                .'Recompute the hash and update "integrity"; see "Re-pinning" in nubs/webnubs-estimate/README.md.',
        );
    }

    #[Test]
    public function the_nub_installs_verified_from_its_own_manifest(): void
    {
        $this->artisan('grout:install', [
            'from' => base_path('nubs/webnubs-estimate'),
            '--manifest' => base_path('nubs/webnubs-estimate/manifest.json'),
        ])
            ->expectsOutputToContain('verified')
            ->assertSuccessful();

        $manifest = Manifest::fromFile(base_path('nubs/webnubs-estimate/manifest.json'));

        $this->assertDatabaseCount('installed_modules', 1);
        $module = InstalledModule::firstWhere('path', 'widgets/webnubs-estimate.js');
        $this->assertNotNull($module);
        $this->assertSame((string) $manifest->entries[0]->integrity, (string) $module->integrity);
        $this->assertSame('Numeric estimate', $module->title);

        $hex16 = substr(hash_file('sha256', base_path('nubs/webnubs-estimate/webnubs-estimate.js')), 0, 16);
        $this->assertSame("widgets/{$hex16}/webnubs-estimate.js", $module->served_path);
        $this->assertFileEquals(
            base_path('nubs/webnubs-estimate/webnubs-estimate.js'),
            "{$this->publicRoot}/widgets/{$hex16}/webnubs-estimate.js",
        );
        $this->assertSame([$hex16], array_values(array_diff(
            scandir("{$this->publicRoot}/widgets"),
            ['.', '..'],
        )));
    }

    #[Test]
    public function the_installed_nub_reaches_the_page_at_its_served_path_and_still_verifies(): void
    {
        $this->artisan('grout:install', [
            'from' => base_path('nubs/webnubs-estimate'),
            '--manifest' => base_path('nubs/webnubs-estimate/manifest.json'),
        ])->assertSuccessful();

        $this->seed(DemoContentSeeder::class);
        $mcq = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';
        InstalledModule::create([
            'path' => 'widgets/webnubs-widget-mcq.js',
            'served_path' => ModuleInstaller::servedPath('widgets/webnubs-widget-mcq.js', Integrity::parse($mcq)->digest),
            'integrity' => $mcq,
            'title' => 'Multiple choice question',
        ]);

        $html = $this->get('/content/estimation-demo')->assertOk()->getContent();
        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m);
        $boot = json_decode($m[1] ?? 'null', true, flags: JSON_THROW_ON_ERROR);

        $nub = InstalledModule::firstWhere('path', 'widgets/webnubs-estimate.js');
        $pin = (string) Manifest::fromFile(base_path('nubs/webnubs-estimate/manifest.json'))->entries[0]->integrity;
        $module = $boot['content']['widgets'][1]['module'];
        $hex16 = substr(hash_file('sha256', base_path('nubs/webnubs-estimate/webnubs-estimate.js')), 0, 16);

        $this->assertSame('./'.$nub->served_path, $module['path']);
        $this->assertStringContainsString("/{$hex16}/", $module['path']);
        $this->assertSame($pin, $module['integrity']);
        $this->assertTrue(Integrity::parse($module['integrity'])->matchesFile("{$this->publicRoot}/{$nub->served_path}"));
    }

    #[Test]
    public function trust_mode_installs_the_module_and_never_the_manifest(): void
    {
        $this->artisan('grout:install', [
            'from' => base_path('nubs/webnubs-estimate'),
            '--trust-on-first-install' => true,
        ])->assertSuccessful();

        $this->assertSame(
            ['widgets/webnubs-estimate.js'],
            InstalledModule::orderBy('path')->pluck('path')->all(),
        );
    }
}
