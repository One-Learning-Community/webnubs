<?php

namespace Tests\Feature;

use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * `GET /placeholder/{width}x{height}`: a test image this host draws itself, so an author with
 * no asset picker has an image address to type that the page's policy lets through
 * (`img-src 'self'`).
 */
class PlaceholderImageTest extends TestCase
{
    #[Test]
    public function it_draws_an_svg_of_the_size_asked_for_with_the_size_written_on_it(): void
    {
        $response = $this->get('/placeholder/800x600')->assertOk();

        $this->assertSame('image/svg+xml', $response->headers->get('Content-Type'));
        $svg = $response->getContent();
        $this->assertStringStartsWith('<svg xmlns="http://www.w3.org/2000/svg"', $svg);
        $this->assertStringContainsString('width="800" height="600" viewBox="0 0 800 600"', $svg);
        $this->assertStringContainsString('>800 × 600</text>', $svg);
    }

    #[Test]
    public function the_same_address_is_always_the_same_image_and_may_be_kept(): void
    {
        $first = $this->get('/placeholder/320x200');
        $second = $this->get('/placeholder/320x200');

        $this->assertSame($first->getContent(), $second->getContent());
        $this->assertStringContainsString('immutable', (string) $first->headers->get('Cache-Control'));
        $this->assertStringContainsString('public', (string) $first->headers->get('Cache-Control'));
    }

    #[Test]
    public function it_is_served_as_an_image_and_nothing_else(): void
    {
        $response = $this->get('/placeholder/10x10')->assertOk();

        $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        $this->assertSame("default-src 'none'", $response->headers->get('Content-Security-Policy'));
        $this->assertStringNotContainsString('<script', $response->getContent());
    }

    #[Test]
    public function it_starts_no_session_and_sets_no_cookie(): void
    {
        // The response is marked public and kept for a year: a cookie on it would be one
        // visitor's session handed to whoever a shared cache serves next.
        $response = $this->get('/placeholder/10x10')->assertOk();

        $this->assertSame([], $response->headers->getCookies());
        $this->assertFalse($response->headers->has('Set-Cookie'));
    }

    #[Test]
    public function a_size_it_will_not_draw_is_not_found(): void
    {
        foreach (['0x10', '10x0', '4001x10', '10x4001', '10', 'axb', '10x10x10', '-5x10', '1e3x10'] as $size) {
            $this->get("/placeholder/{$size}")->assertNotFound();
        }
        $this->get('/placeholder/4000x4000')->assertOk();
        $this->get('/placeholder/1x1')->assertOk();
    }
}
