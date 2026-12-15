<?php

namespace Tests\Delivery;

use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Page\PreparesPages;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Content\ModuleResolver;

final class ModuleResolverTest extends PackageTestCase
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

    private function resolver(): ModuleResolver
    {
        return $this->app->make(ModuleResolver::class);
    }

    #[Test]
    public function a_reference_resolves_to_the_row_with_that_hash_even_when_superseded(): void
    {
        $old = $this->installModule('widgets/mcq.js', bytes: 'one', current: false);
        $this->installModule('widgets/mcq.js', bytes: 'two');

        $found = $this->resolver()->resolve($this->app->make(ModuleReferences::class)->for($old));

        $this->assertSame($old->id, $found?->id);
    }

    #[Test]
    public function a_decoded_object_resolves_like_an_array(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $reference = json_decode(json_encode($this->app->make(ModuleReferences::class)->for($module)));

        $this->assertSame($module->id, $this->resolver()->resolve($reference)?->id);
    }

    #[Test]
    public function a_path_string_resolves_to_the_current_version_of_that_path(): void
    {
        $this->installModule('widgets/mcq.js', bytes: 'one', current: false);
        $new = $this->installModule('widgets/mcq.js', bytes: 'two');

        $this->assertSame($new->id, $this->resolver()->resolve('widgets/mcq.js')?->id);
    }

    #[Test]
    public function anything_else_resolves_to_nothing(): void
    {
        $module = $this->installModule('widgets/mcq.js');

        foreach ([null, 3, [], ['integrity' => 4], ['integrity' => 'nope'], 'widgets/unknown.js', ['integrity' => 'sha256-'.hash('sha256', 'x')]] as $value) {
            $this->assertNull($this->resolver()->resolve($value), json_encode($value));
        }
        $this->assertNotNull($module);
    }
}
