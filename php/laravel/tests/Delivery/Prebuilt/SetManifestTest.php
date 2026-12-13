<?php

namespace Tests\Delivery\Prebuilt;

use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSetRefused;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Delivery\Prebuilt\SetManifest;

final class SetManifestTest extends TestCase
{
    private const BUILD = '0123456789abcdef';

    private static function runtime(array $over = []): array
    {
        return [
            'format' => 1, 'build' => self::BUILD,
            'imports' => ['lit' => 'lit.js'], 'viewer' => 'viewer.js',
            'files' => ['lit.js' => 'sha384-x', 'viewer.js' => 'sha384-y'],
            'substrates' => [], 'optional' => [], ...$over,
        ];
    }

    private static function player(array $over = []): array
    {
        return [
            'format' => 1, 'dataFormat' => 1, 'build' => self::BUILD, 'boot' => 'boot.js', 'frameBoot' => 'frame-boot.js',
            'imports' => ['@webnubs/player/adapter' => 'adapter.js'],
            'externals' => ['@webnubs/viewer'],
            'files' => ['boot.js' => 'sha384-a', 'frame-boot.js' => 'sha384-b', 'adapter.js' => 'sha384-c'], ...$over,
        ];
    }

    #[Test]
    public function it_reads_a_runtime_and_a_player(): void
    {
        $runtime = SetManifest::fromJson(SetKind::Runtime, json_encode(self::runtime()));
        $this->assertSame(self::BUILD, $runtime->build);
        $this->assertSame(['lit', '@webnubs/viewer'], $runtime->supplied());

        $player = SetManifest::fromJson(SetKind::Player, json_encode(self::player()));
        $this->assertSame(['@webnubs/viewer'], $player->externals);
        $this->assertSame(1, $player->dataFormat);
    }

    #[Test]
    public function it_refuses_an_unknown_format(): void
    {
        $this->expectException(PrebuiltSetRefused::class);
        $this->expectExceptionMessage('format 2');
        SetManifest::fromJson(SetKind::Runtime, json_encode(self::runtime(['format' => 2])));
    }

    #[Test]
    public function it_refuses_a_file_name_that_is_not_plain(): void
    {
        foreach (['../x.js', 'a/b.js', '.hidden.js', 'x.mjs', '-x.js'] as $bad) {
            try {
                SetManifest::fromJson(SetKind::Runtime, json_encode(self::runtime(['files' => ['lit.js' => 'sha384-x', 'viewer.js' => 'sha384-y', $bad => 'sha384-z']])));
                $this->fail("accepted {$bad}");
            } catch (PrebuiltSetRefused $e) {
                $this->assertStringContainsString($bad, $e->getMessage());
            }
        }
    }

    #[Test]
    public function it_refuses_a_mapped_file_that_is_not_listed(): void
    {
        $this->expectException(PrebuiltSetRefused::class);
        $this->expectExceptionMessage('viewer.js');
        SetManifest::fromJson(SetKind::Runtime, json_encode(self::runtime(['files' => ['lit.js' => 'sha384-x']])));
    }

    #[Test]
    public function it_refuses_a_build_that_is_not_sixteen_hex(): void
    {
        $this->expectException(PrebuiltSetRefused::class);
        SetManifest::fromJson(SetKind::Player, json_encode(self::player(['build' => '../etc'])));
    }

    #[Test]
    public function it_refuses_a_player_without_its_data_format_or_boot(): void
    {
        foreach (['dataFormat', 'boot', 'frameBoot', 'externals'] as $key) {
            $document = self::player();
            unset($document[$key]);
            try {
                SetManifest::fromJson(SetKind::Player, json_encode($document));
                $this->fail("accepted a player without {$key}");
            } catch (PrebuiltSetRefused $e) {
                $this->assertStringContainsString($key, $e->getMessage());
            }
        }
    }

    #[Test]
    public function it_refuses_a_document_that_is_not_json(): void
    {
        $this->expectException(PrebuiltSetRefused::class);
        SetManifest::fromJson(SetKind::Runtime, '{nope');
    }
}
