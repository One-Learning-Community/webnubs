<?php

namespace Tests\Feature\Grout;

use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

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

        config([
            'filesystems.disks.grout_public.root' => $this->publicRoot,
            'filesystems.disks.grout_authoring.root' => "{$this->base}/authoring",
            'webnubs.registry.module_prefix' => '',
            'webnubs.registry.staging' => "{$this->base}/staging",
        ]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->base);

        parent::tearDown();
    }

    /** The one entry of the nub's own listed manifest. */
    private static function entry(): object
    {
        $manifest = json_decode((string) file_get_contents(base_path('nubs/webnubs-estimate/manifest.json')), false, 512, JSON_THROW_ON_ERROR);

        return $manifest->modules[0];
    }

    #[Test]
    public function the_publisher_manifest_pins_the_committed_module(): void
    {
        $entry = self::entry();

        $this->assertSame('webnubs-estimate.js', $entry->module->path);
        $this->assertSame('Numeric estimate', $entry->title);
        $pin = Integrity::parse($entry->module->integrity);
        $this->assertSame(
            (string) Integrity::ofFile(base_path('nubs/webnubs-estimate/webnubs-estimate.js'), $pin->algorithm),
            (string) $pin,
            'webnubs-estimate.js changed without re-pinning nubs/webnubs-estimate/manifest.json. '
                .'Recompute the hash and update "integrity"; see "Re-pinning" in nubs/webnubs-estimate/README.md.',
        );
    }

    #[Test]
    public function the_nub_installs_verified_from_its_own_manifest(): void
    {
        $this->artisan('webnubs:install', [
            'from' => base_path('nubs/webnubs-estimate'),
            '--manifest' => base_path('nubs/webnubs-estimate/manifest.json'),
        ])
            ->expectsOutputToContain('verified')
            ->assertSuccessful();

        $this->assertDatabaseCount('webnubs_installed_modules', 1);
        $module = InstalledModule::firstWhere('path', 'widgets/webnubs-estimate.js');
        $this->assertNotNull($module);
        $this->assertSame((string) Integrity::parse(self::entry()->module->integrity), (string) $module->integrity);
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
        $this->artisan('webnubs:install', [
            'from' => base_path('nubs/webnubs-estimate'),
            '--manifest' => base_path('nubs/webnubs-estimate/manifest.json'),
        ])->assertSuccessful();

        $this->seed(DemoContentSeeder::class);
        $mcq = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';
        InstalledModule::create([
            'path' => 'widgets/webnubs-widget-mcq.js',
            'name' => 'test-'.basename('widgets/webnubs-widget-mcq.js', '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath('widgets/webnubs-widget-mcq.js', Integrity::parse($mcq)->digest),
            'integrity' => $mcq,
            'title' => 'Multiple choice question',
        ]);

        $html = $this->get('/content/estimation-demo')->assertOk()->getContent();
        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m);
        $boot = json_decode($m[1] ?? 'null', true, flags: JSON_THROW_ON_ERROR);

        $nub = InstalledModule::firstWhere('path', 'widgets/webnubs-estimate.js');
        $pin = (string) Integrity::parse(self::entry()->module->integrity);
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
        $this->artisan('webnubs:install', [
            'from' => base_path('nubs/webnubs-estimate'),
            '--trust-on-first-install' => true,
        ])->assertSuccessful();

        $this->assertSame(
            ['widgets/webnubs-estimate.js'],
            InstalledModule::orderBy('path')->pluck('path')->all(),
        );
    }
}
