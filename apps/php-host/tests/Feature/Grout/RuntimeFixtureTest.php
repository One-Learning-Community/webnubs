<?php

namespace Tests\Feature\Grout;

use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * The runtime these tests install is built from tests/fixtures/runtime.json. It must keep mapping
 * what @webnubs/host-runtime maps, or every page test would pass against a runtime nobody ships.
 */
class RuntimeFixtureTest extends TestCase
{
    #[Test]
    public function the_fixture_maps_what_the_package_maps(): void
    {
        $real = config('grout.workspace').'/packages/host-runtime/dist/runtime.json';
        if (! is_file($real)) {
            $this->markTestSkipped("No built @webnubs/host-runtime at {$real}; run pnpm --filter @webnubs/host-runtime build.");
        }
        $fixture = self::runtimeManifest();
        $package = json_decode((string) file_get_contents($real), true, flags: JSON_THROW_ON_ERROR);

        $this->assertSame($package['imports'], $fixture['imports']);
        $this->assertSame($package['viewer'], $fixture['viewer']);
        $this->assertSame($package['substrates'], $fixture['substrates']);
        $this->assertSame($package['optional'], $fixture['optional']);
        $this->assertSame(array_keys($package['files']), array_keys($fixture['files']));
    }
}
