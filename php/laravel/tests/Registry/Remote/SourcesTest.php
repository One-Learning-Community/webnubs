<?php

namespace Tests\Registry\Remote;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Registry\Remote\PackageSpec;
use WebNubs\Laravel\Registry\Remote\RegistryRefused;
use WebNubs\Laravel\Registry\Remote\Source;
use WebNubs\Laravel\Registry\Remote\Sources;

final class SourcesTest extends TestCase
{
    /** @param array<string, mixed> $over */
    private function sources(array $over = []): Sources
    {
        return new Sources(array_replace([
            'default' => ['url' => 'https://registry.npmjs.org', 'token' => 'default-token', 'tarball_hosts' => []],
            'scopes' => [
                '@acme' => ['url' => 'https://npm.acme.test/', 'token' => 'acme-token', 'tarball_hosts' => ['cdn.acme.test']],
            ],
        ], $over));
    }

    private function spec(string $spec): PackageSpec
    {
        return PackageSpec::parse($spec);
    }

    #[Test]
    public function a_scoped_name_uses_its_scope_source(): void
    {
        $source = $this->sources()->for($this->spec('@acme/w'));

        $this->assertSame('https://npm.acme.test', $source->url);
        $this->assertSame('acme-token', $source->token);
        $this->assertSame(['cdn.acme.test'], $source->tarballHosts);
    }

    #[Test]
    public function an_unscoped_name_uses_the_default(): void
    {
        $source = $this->sources()->for($this->spec('w'));

        $this->assertSame('https://registry.npmjs.org', $source->url);
        $this->assertSame('default-token', $source->token);
    }

    #[Test]
    public function a_scope_with_no_source_uses_the_default(): void
    {
        $this->assertSame('https://registry.npmjs.org', $this->sources()->for($this->spec('@other/w'))->url);
    }

    #[Test]
    public function an_override_replaces_the_url_and_keeps_no_token_for_an_unlisted_registry(): void
    {
        $source = $this->sources()->for($this->spec('@acme/w'), 'https://other.example/npm');

        $this->assertSame('https://other.example/npm', $source->url);
        $this->assertNull($source->token);
        $this->assertSame([], $source->tarballHosts);
    }

    #[Test]
    public function an_override_with_a_listed_origin_keeps_that_sources_token_and_tarball_hosts(): void
    {
        $source = $this->sources()->for($this->spec('w'), 'https://npm.acme.test/some/path');

        $this->assertSame('https://npm.acme.test/some/path', $source->url);
        $this->assertSame('acme-token', $source->token);
        $this->assertSame(['cdn.acme.test'], $source->tarballHosts);
    }

    #[Test]
    public function the_token_follows_the_origin_exactly(): void
    {
        $this->assertNull($this->sources()->for($this->spec('w'), 'https://npm.acme.test:8443')->token);
        $this->assertNull($this->sources()->for($this->spec('w'), 'https://acme.test')->token);
        $this->assertNull($this->sources()->for($this->spec('w'), 'https://npm.acme.test.evil.example')->token);
    }

    /** @return iterable<string, array{string}> */
    public static function loopbackUrls(): iterable
    {
        yield 'localhost' => ['http://localhost:4873'];
        yield 'ipv4 loopback' => ['http://127.0.0.1:4873'];
        yield 'another 127 address' => ['http://127.5.6.7:4873'];
        yield 'ipv6 loopback' => ['http://[::1]:4873'];
    }

    #[Test]
    #[DataProvider('loopbackUrls')]
    public function plain_http_is_allowed_for_a_loopback_host(string $url): void
    {
        $this->assertSame($url, $this->sources()->for($this->spec('w'), $url)->url);
    }

    /** @return iterable<string, array{string}> */
    public static function refusedUrls(): iterable
    {
        yield 'http on a named host' => ['http://registry.example'];
        yield 'http on a private address' => ['http://10.0.0.5'];
        yield 'credentials in the url' => ['https://user:pw@registry.example'];
        yield 'not a url' => ['registry.example'];
        yield 'another scheme' => ['ftp://registry.example'];
        yield 'a file url' => ['file:///etc/passwd'];
        yield 'empty' => [''];
    }

    #[Test]
    #[DataProvider('refusedUrls')]
    public function an_override_that_breaks_the_url_rules_is_refused(string $url): void
    {
        $this->expectException(RegistryRefused::class);

        $this->sources()->for($this->spec('w'), $url);
    }

    #[Test]
    public function a_configured_url_is_held_to_the_same_rules(): void
    {
        $sources = new Sources(['default' => ['url' => 'http://registry.example', 'token' => null, 'tarball_hosts' => []], 'scopes' => []]);

        $this->expectException(RegistryRefused::class);

        $sources->for($this->spec('w'));
    }

    #[Test]
    public function the_url_loses_a_trailing_slash(): void
    {
        $this->assertSame('https://registry.npmjs.org', $this->sources()->for($this->spec('w'), 'https://registry.npmjs.org/')->url);
    }

    #[Test]
    public function a_source_names_its_origin_and_host(): void
    {
        $plain = new Source('https://registry.npmjs.org/npm');
        $ported = new Source('https://npm.acme.test:8443');

        $this->assertSame('https://registry.npmjs.org', $plain->origin());
        $this->assertSame('registry.npmjs.org', $plain->host());
        $this->assertSame('https://npm.acme.test:8443', $ported->origin());
        $this->assertSame('npm.acme.test', $ported->host());
    }
}
