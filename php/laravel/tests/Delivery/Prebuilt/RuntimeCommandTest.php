<?php

namespace Tests\Delivery\Prebuilt;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;

final class RuntimeCommandTest extends PackageTestCase
{
    use BuildsSets;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSets();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    #[Test]
    public function a_folder_installs_then_reports_unchanged(): void
    {
        $dir = $this->runtimeSet();
        $build = json_decode((string) file_get_contents("{$dir}/runtime.json"), true)['build'];

        $this->artisan('webnubs:runtime', ['dir' => $dir])->expectsOutput("runtime: build {$build} installed and active")->assertSuccessful();
        $this->artisan('webnubs:runtime', ['dir' => $dir])->expectsOutput("runtime: build {$build} unchanged")->assertSuccessful();
    }

    #[Test]
    public function an_earlier_build_reports_already_installed(): void
    {
        $one = $this->runtimeSet('one');
        $this->artisan('webnubs:runtime', ['dir' => $one])->assertSuccessful();
        $this->artisan('webnubs:runtime', ['dir' => $this->runtimeSet('two')])->assertSuccessful();

        $build = json_decode((string) file_get_contents("{$one}/runtime.json"), true)['build'];
        $this->artisan('webnubs:runtime', ['dir' => $one])->expectsOutput("runtime: build {$build} already installed; now active")->assertSuccessful();
    }

    #[Test]
    public function an_archive_installs_with_its_pin(): void
    {
        [$bytes, $integrity] = $this->packSet($this->runtimeSet());
        file_put_contents($file = "{$this->base}/runtime.tgz", $bytes);

        $this->artisan('webnubs:runtime', ['--archive' => $file, '--integrity' => $integrity])
            ->expectsOutputToContain('installed and active')->assertSuccessful();
        $this->assertSame(1, PrebuiltSetRecord::where('active', true)->count());
    }

    #[Test]
    public function a_refusal_prints_the_reason_and_exits_one(): void
    {
        $dir = $this->runtimeSet();
        file_put_contents("{$dir}/lit.js", 'tampered');

        $this->artisan('webnubs:runtime', ['dir' => $dir])
            ->expectsOutputToContain('lit.js')
            ->expectsOutputToContain('Nothing changed; the active runtime is unchanged.')
            ->assertExitCode(1);
        $this->assertSame(0, PrebuiltSetRecord::count());
    }

    #[Test]
    public function an_archive_without_a_pin_is_refused(): void
    {
        $this->artisan('webnubs:runtime', ['--archive' => "{$this->base}/x.tgz"])
            ->expectsOutputToContain('--integrity')->assertExitCode(1);
    }

    #[Test]
    public function it_needs_a_folder_or_an_archive_and_not_both(): void
    {
        $this->artisan('webnubs:runtime')->expectsOutputToContain('folder')->assertExitCode(1);
        $this->artisan('webnubs:runtime', ['dir' => $this->base, '--archive' => 'x.tgz', '--integrity' => 'sha512-x'])
            ->expectsOutputToContain('stands alone')->assertExitCode(1);
    }

    #[Test]
    public function a_missing_folder_is_named(): void
    {
        $this->artisan('webnubs:runtime', ['dir' => "{$this->base}/nope"])->expectsOutputToContain('No directory')->assertExitCode(1);
    }
}
