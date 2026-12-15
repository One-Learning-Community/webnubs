<?php

namespace Tests\Delivery;

use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Page\PreparesPages;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;

final class ModuleReferencesTest extends PackageTestCase
{
    use PreparesPages;

    protected function setUp(): void
    {
        parent::setUp();
        $this->preparePages(runtime: false, player: false);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    private function references(): ModuleReferences
    {
        return $this->app->make(ModuleReferences::class);
    }

    #[Test]
    public function it_builds_the_url_and_the_sri_of_an_installed_module(): void
    {
        $module = $this->installModule('widgets/mcq.js');

        $reference = $this->references()->for($module);

        $this->assertSame(['url', 'integrity'], array_keys($reference));
        $this->assertSame(self::ASSETS.'/'.$module->served_path, $reference['url']);
        $this->assertSame($module->integrity->toSri(), $reference['integrity']);
    }

    #[Test]
    public function the_url_is_the_one_the_page_serves_the_module_from(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $page = $this->app->make(ViewerInputs::class)->forEntries('c', 1, [['widgetId' => 'w', 'module' => 'widgets/mcq.js', 'config' => (object) [], 'configVersion' => 1]], true);

        $served = $page['origins']['primary'].ltrim($page['content']['widgets'][0]['module']['path'], './');

        $this->assertSame($served, $this->references()->for($module)['url']);
    }

    #[Test]
    public function a_row_without_a_served_path_is_refused(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $module->served_path = null;

        $this->expectException(\InvalidArgumentException::class);
        $this->references()->for($module);
    }
}
