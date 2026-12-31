<?php

namespace Tests\Delivery\Page;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Page\CspNonce;
use WebNubs\Laravel\Delivery\Page\Isolation;
use WebNubs\Laravel\Delivery\Page\PlayerPolicy;

final class PlayerPolicyTest extends PackageTestCase
{
    private string $host;

    protected function setUp(): void
    {
        parent::setUp();
        $this->host = rtrim(url('/'), '/');
        $this->app->instance(CspNonce::class, new class implements CspNonce
        {
            public function value(): string
            {
                return 'NONCE';
            }
        });
    }

    private function policy(): PlayerPolicy
    {
        return $this->app->make(PlayerPolicy::class);
    }

    #[Test]
    public function inline_is_grout_hosts_policy(): void
    {
        config(['webnubs.delivery.assets_url' => $this->host.'/grout']);

        $this->assertSame([
            'default-src' => ["'self'"],
            'script-src' => ["'self'", 'blob:', "'nonce-NONCE'"],
            'style-src' => ["'self'", "'nonce-NONCE'"],
            'img-src' => ["'self'", 'data:'],
            'connect-src' => ["'self'"],
        ], $this->policy()->directives());
    }

    #[Test]
    public function configured_frame_sources_let_a_widget_frame_its_player(): void
    {
        config(['webnubs.delivery.assets_url' => $this->host.'/grout', 'webnubs.delivery.frame_sources' => ['https://www.youtube-nocookie.com']]);

        $this->assertSame(['https://www.youtube-nocookie.com'], $this->policy()->directives()['frame-src']);
    }

    #[Test]
    public function configured_asset_sources_reach_images_and_media_inline(): void
    {
        config(['webnubs.delivery.assets_url' => $this->host.'/grout', 'webnubs.delivery.asset_sources' => ['https://media.example']]);

        $inline = $this->policy()->directives();

        $this->assertSame(["'self'", 'data:', 'https://media.example'], $inline['img-src']);
        $this->assertSame(["'self'", 'https://media.example'], $inline['media-src']);
    }

    #[Test]
    public function configured_asset_sources_reach_the_frame_document(): void
    {
        config(['webnubs.delivery.assets_url' => $this->host.'/grout', 'webnubs.delivery.asset_sources' => ['https://media.example']]);

        $frame = $this->policy()->frameDirectives();

        $this->assertSame([$this->host, 'data:', 'https://media.example'], $frame['img-src']);
        $this->assertSame([$this->host, 'https://media.example'], $frame['media-src']);
    }

    /** The framed outer page shows no content images, so its policy has no reason to widen. */
    #[Test]
    public function the_framed_outer_page_ignores_asset_sources(): void
    {
        config(['webnubs.delivery.assets_url' => $this->host.'/grout', 'webnubs.delivery.isolation' => 'frame']);
        $without = $this->policy()->directives();

        config(['webnubs.delivery.asset_sources' => ['https://media.example']]);

        $this->assertSame($without, $this->policy()->directives());
    }

    #[Test]
    public function an_explicit_inline_mode_under_a_frame_config_keeps_blob(): void
    {
        config(['webnubs.delivery.isolation' => 'frame', 'webnubs.delivery.assets_url' => $this->host.'/grout']);

        $this->assertNotContains('blob:', $this->policy()->directives()['script-src']);
        $this->assertSame(["'self'", 'blob:', "'nonce-NONCE'"], $this->policy()->directives(Isolation::Inline)['script-src']);
    }

    #[Test]
    public function same_origin_adds_nothing(): void
    {
        config(['webnubs.delivery.assets_url' => $this->host.'/storage/grout']);

        $inline = $this->policy()->directives();
        $frame = $this->policy()->frameDirectives();

        $this->assertSame(["'self'", 'blob:', "'nonce-NONCE'"], $inline['script-src']);
        $this->assertSame(["'self'"], $inline['connect-src']);
        $this->assertSame([$this->host, 'blob:', "'nonce-NONCE'"], $frame['script-src']);
        $this->assertSame([$this->host], $frame['connect-src']);
    }

    #[Test]
    public function cdn_origin_is_allowed(): void
    {
        config(['webnubs.delivery.assets_url' => 'https://cdn.example/grout']);

        $inline = $this->policy()->directives();
        $frame = $this->policy()->frameDirectives();

        $this->assertContains('https://cdn.example', $inline['script-src']);
        $this->assertContains('https://cdn.example', $frame['script-src']);
        $this->assertContains('https://cdn.example', $frame['style-src']);
        $this->assertContains('https://cdn.example', $frame['img-src']);
        $this->assertContains('https://cdn.example', $frame['connect-src']);
        // The viewer fetches each widget's bytes from the same base, then imports them from a blob.
        $this->assertContains('https://cdn.example', $inline['connect-src']);
    }

    #[Test]
    public function a_cdn_with_a_port_is_named_with_it(): void
    {
        config(['webnubs.delivery.assets_url' => 'http://127.0.0.1:8081/grout']);

        $this->assertContains('http://127.0.0.1:8081', $this->policy()->directives()['script-src']);
    }

    #[Test]
    public function the_framed_outer_page_drops_blob_and_may_frame_only_this_host(): void
    {
        config(['webnubs.delivery.assets_url' => $this->host.'/grout', 'webnubs.delivery.isolation' => 'frame']);

        $outer = $this->policy()->directives();

        $this->assertSame(["'self'", "'nonce-NONCE'"], $outer['script-src']);
        $this->assertSame([$this->host], $outer['frame-src']);
        $this->assertSame(["'self'"], $outer['default-src']);
    }

    #[Test]
    public function the_framed_outer_page_may_load_the_player_from_a_cdn(): void
    {
        config(['webnubs.delivery.assets_url' => 'https://cdn.example/grout', 'webnubs.delivery.isolation' => 'frame']);

        $this->assertSame(["'self'", "'nonce-NONCE'", 'https://cdn.example'], $this->policy()->directives()['script-src']);
    }

    #[Test]
    public function the_frame_document_is_sandboxed_and_names_the_host_origin(): void
    {
        config(['webnubs.delivery.assets_url' => $this->host.'/grout']);

        $this->assertSame([
            'sandbox' => ['allow-scripts'],
            'default-src' => ["'none'"],
            'script-src' => [$this->host, 'blob:', "'nonce-NONCE'"],
            'style-src' => [$this->host, "'nonce-NONCE'"],
            'img-src' => [$this->host, 'data:'],
            'media-src' => [$this->host],
            'connect-src' => [$this->host],
            'base-uri' => ["'none'"],
            'form-action' => ["'none'"],
            'frame-ancestors' => [$this->host],
        ], $this->policy()->frameDirectives());
    }

    #[Test]
    public function a_recording_plays_from_wherever_an_image_loads_from(): void
    {
        config(['webnubs.delivery.assets_url' => 'https://cdn.example/grout']);

        // Inline: media falls back to default-src, which is this host.
        $inline = $this->policy()->directives();
        $this->assertSame(["'self'"], $inline['default-src']);
        $this->assertArrayNotHasKey('media-src', $inline);

        // The frame document starts from 'none', so it has to say so.
        $frame = $this->policy()->frameDirectives();
        $this->assertSame(["'none'"], $frame['default-src']);
        $this->assertSame([$this->host, 'https://cdn.example'], $frame['media-src']);
        $this->assertSame(array_values(array_diff($frame['img-src'], ['data:'])), $frame['media-src']);
    }

    #[Test]
    public function the_header_joins_directives(): void
    {
        $this->assertSame(
            "default-src 'self'; script-src 'self' blob:",
            $this->policy()->header(['default-src' => ["'self'"], 'script-src' => ["'self'", 'blob:']]),
        );
    }

    #[Test]
    public function the_host_origin_keeps_a_port(): void
    {
        url()->forceRootUrl('http://localhost:8000');
        config(['webnubs.delivery.assets_url' => 'http://localhost:8000/grout', 'webnubs.delivery.isolation' => 'frame']);

        $this->assertSame(['http://localhost:8000'], $this->policy()->directives()['frame-src']);
    }
}
