<?php

namespace Tests\Feature\Grout;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * The demo media this host serves are copies of the widgets' own example files. A copy that
 * drifts would have the seeded demo showing something its attribution record does not describe.
 */
class DemoMediaTest extends TestCase
{
    /** @return array<string, array{string, string}> */
    public static function copies(): array
    {
        return [
            'the sailing boat' => ['demo-media/sailing-boat.svg', 'widgets/image-hotspots/examples/media/sailing-boat.svg'],
            'the three notes' => ['demo-media/three-notes.wav', 'widgets/audio/examples/media/three-notes.wav'],
        ];
    }

    #[Test]
    #[DataProvider('copies')]
    public function the_copy_this_host_serves_is_the_widgets_own_file(string $served, string $source): void
    {
        $workspace = rtrim((string) config('grout.workspace'), '/');

        $this->assertFileExists("{$workspace}/{$source}");
        $this->assertSame(
            hash_file('sha256', "{$workspace}/{$source}"),
            hash_file('sha256', public_path($served)),
        );
    }
}
