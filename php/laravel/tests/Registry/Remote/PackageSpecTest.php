<?php

namespace Tests\Registry\Remote;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Registry\Remote\PackageSpec;
use WebNubs\Laravel\Registry\Remote\RegistryRefused;

final class PackageSpecTest extends TestCase
{
    #[Test]
    public function it_parses_a_plain_name_with_the_latest_selector(): void
    {
        $spec = PackageSpec::parse('widget-mcq');

        $this->assertSame('widget-mcq', $spec->name);
        $this->assertSame('latest', $spec->selector);
        $this->assertNull($spec->scope());
        $this->assertSame('widget-mcq', $spec->encodedName());
        $this->assertFalse($spec->isExactVersion());
        $this->assertSame('widget-mcq@latest', (string) $spec);
    }

    #[Test]
    public function it_parses_a_scoped_name_and_an_exact_version(): void
    {
        $spec = PackageSpec::parse('@acme/w@1.2.3');

        $this->assertSame('@acme/w', $spec->name);
        $this->assertSame('1.2.3', $spec->selector);
        $this->assertSame('@acme', $spec->scope());
        $this->assertSame('@acme%2Fw', $spec->encodedName());
        $this->assertTrue($spec->isExactVersion());
        $this->assertSame('@acme/w@1.2.3', (string) $spec);
    }

    #[Test]
    public function it_accepts_a_dist_tag_and_a_prerelease_or_build_suffix(): void
    {
        $this->assertFalse(PackageSpec::parse('w@beta')->isExactVersion());
        $this->assertSame('beta', PackageSpec::parse('w@beta')->selector);
        $this->assertTrue(PackageSpec::parse('w@1.2.3+build.5')->isExactVersion());
        $this->assertTrue(PackageSpec::parse('w@1.2.3-rc.1')->isExactVersion());
        $this->assertSame('1.2.3+build.5', PackageSpec::parse('@a/w@1.2.3+build.5')->selector);
    }

    /** @return iterable<string, array{string}> */
    public static function whatNpmWouldNotName(): iterable
    {
        yield 'a path up' => ['../x'];
        yield 'two slashes' => ['@a/b/c'];
        yield 'uppercase' => ['A'];
        yield 'a space' => ['a b'];
        yield 'an empty selector' => ['a@'];
        yield 'a slash in the selector' => ['a@1/2'];
        yield 'a query' => ['a@1.2.3?x=1'];
        yield 'empty' => [''];
        yield 'too long' => [str_repeat('a', 215)];
        yield 'a leading dot' => ['.hidden'];
        yield 'a leading underscore' => ['_x'];
        yield 'a scope with no name' => ['@acme/'];
        yield 'a range' => ['a@^1.2.3'];
        yield 'a percent escape' => ['a%2fb'];
    }

    #[Test]
    #[DataProvider('whatNpmWouldNotName')]
    public function it_refuses_what_npm_would_not_name(string $spec): void
    {
        $this->expectException(RegistryRefused::class);

        PackageSpec::parse($spec);
    }
}
