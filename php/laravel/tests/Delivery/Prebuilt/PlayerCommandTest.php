<?php

namespace Tests\Delivery\Prebuilt;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;

final class PlayerCommandTest extends PackageTestCase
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
        $dir = $this->playerSet();
        $build = json_decode((string) file_get_contents("{$dir}/player.json"), true)['build'];

        $this->artisan('webnubs:player', ['dir' => $dir])->expectsOutput("player: build {$build} installed and active")->assertSuccessful();
        $this->artisan('webnubs:player', ['dir' => $dir])->expectsOutput("player: build {$build} unchanged")->assertSuccessful();
    }

    #[Test]
    public function an_archive_installs_with_its_pin(): void
    {
        [$bytes, $integrity] = $this->packSet($this->playerSet());
        file_put_contents($file = "{$this->base}/player.tgz", $bytes);

        $this->artisan('webnubs:player', ['--archive' => $file, '--integrity' => $integrity])->assertSuccessful();
        $this->assertSame(1, PrebuiltSetRecord::where('kind', 'player')->where('active', true)->count());
    }

    #[Test]
    public function a_stale_player_is_refused_and_the_active_one_stays(): void
    {
        $this->artisan('webnubs:player', ['dir' => $this->playerSet('one')])->assertSuccessful();
        $active = PrebuiltSetRecord::where('active', true)->value('build');

        $this->artisan('webnubs:player', ['dir' => $this->playerSet('two', dataFormat: 2)])
            ->expectsOutputToContain('dataFormat')
            ->expectsOutputToContain('Nothing changed; the active player is unchanged.')
            ->assertExitCode(1);

        $this->assertSame($active, PrebuiltSetRecord::where('active', true)->value('build'));
        $this->assertSame(1, PrebuiltSetRecord::count());
    }
}
