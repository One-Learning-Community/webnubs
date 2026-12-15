<?php

namespace Tests\Registry\Remote;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Registry\Remote\PackageRegistry;
use WebNubs\Laravel\Registry\Remote\PackageSpec;
use WebNubs\Laravel\Registry\Remote\RegistryRefused;
use WebNubs\Laravel\Registry\Remote\Sources;

final class PackageRegistryTest extends PackageTestCase
{
    use FakeRegistry;

    private const REGISTRY = 'https://registry.example';

    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
    }

    /** @param array<string, mixed> $source @param array<string, mixed> $limits */
    private function registry(array $source = [], array $limits = []): PackageRegistry
    {
        $sources = new Sources([
            'default' => array_replace(['url' => self::REGISTRY, 'token' => 'secret-token', 'tarball_hosts' => []], $source),
            'scopes' => [],
        ]);

        return new PackageRegistry($sources, $this->app->make(Factory::class), array_replace(
            ['max_metadata_bytes' => 1024 * 1024, 'max_archive_bytes' => 1024 * 1024, 'http_timeout' => 5, 'http_connect_timeout' => 2],
            $limits,
        ));
    }

    private function resolve(string $spec, ?PackageRegistry $registry = null): \WebNubs\Laravel\Registry\Remote\ResolvedPackage
    {
        return ($registry ?? $this->registry())->resolve(PackageSpec::parse($spec));
    }

    #[Test]
    public function a_tag_resolves_to_the_exact_version(): void
    {
        $this->fakeRegistry(self::REGISTRY, '@acme/w', ['1.2.0' => $this->fakeWidget('@acme/w', '1.2.0'), '1.3.0' => $this->fakeWidget('@acme/w', '1.3.0')], ['latest' => '1.3.0', 'beta' => '1.2.0']);

        $package = $this->resolve('@acme/w@beta');

        $this->assertSame('1.2.0', $package->version);
        $this->assertSame('@acme/w@1.2.0', $package->spec());
        $this->assertSame(self::REGISTRY.'/@acme/w/-/w-1.2.0.tgz', $package->tarballUrl);
        $this->assertSame(HashAlgorithm::Sha512, $package->integrity->algorithm);
        $this->assertSame('1.3.0', $this->resolve('@acme/w')->version, 'no selector means latest');
        $this->assertSame([self::REGISTRY, '@acme/w'], [$package->origin()->registry, $package->origin()->package]);
    }

    #[Test]
    public function an_exact_version_resolves(): void
    {
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.2.3+build.5' => $this->fakeWidget('w', '1.2.3+build.5'), '2.0.0' => $this->fakeWidget('w', '2.0.0')], ['latest' => '2.0.0']);

        $this->assertSame('1.2.3+build.5', $this->resolve('w@1.2.3+build.5')->version);
    }

    #[Test]
    public function the_request_names_a_scoped_package_encoded_and_asks_for_the_abbreviated_form(): void
    {
        $this->fakeRegistry(self::REGISTRY, '@acme/w', ['1.0.0' => $this->fakeWidget('@acme/w', '1.0.0')], ['latest' => '1.0.0']);

        $this->resolve('@acme/w');

        Http::assertSent(fn (Request $r) => $r->url() === self::REGISTRY.'/@acme%2Fw'
            && $r->header('Accept') === ['application/vnd.npm.install-v1+json']
            && $r->header('Authorization') === ['Bearer secret-token']);
    }

    #[Test]
    public function a_version_or_tag_the_registry_does_not_have_is_refused(): void
    {
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $this->fakeWidget('w', '1.0.0')], ['latest' => '1.0.0']);

        foreach (['w@9.9.9', 'w@beta'] as $spec) {
            try {
                $this->resolve($spec);
                $this->fail("{$spec} should be refused");
            } catch (RegistryRefused $e) {
                $this->assertStringContainsString(explode('@', $spec)[1], $e->getMessage());
            }
        }
    }

    #[Test]
    public function the_strongest_supported_integrity_is_used_when_several_are_listed(): void
    {
        $widget = $this->fakeWidget('w', '1.0.0');
        $sha256 = 'sha256-'.base64_encode(hash('sha256', $widget['bytes'], true));
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $widget + ['distIntegrity' => 'sha1-AAAAAAAAAAAAAAAAAAAAAAAAAAA= '.$sha256.' '.$widget['integrity']]], ['latest' => '1.0.0']);

        $this->assertSame(HashAlgorithm::Sha512, $this->resolve('w')->integrity->algorithm);
    }

    #[Test]
    public function a_version_with_only_a_sha1_shasum_is_refused_naming_the_algorithm(): void
    {
        $widget = $this->fakeWidget('w', '1.0.0');
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $widget + ['distIntegrity' => null, 'dist' => ['integrity' => null, 'shasum' => sha1($widget['bytes'])]]], ['latest' => '1.0.0']);

        $this->expectException(RegistryRefused::class);
        $this->expectExceptionMessageMatches('/sha1|shasum/i');

        $this->resolve('w');
    }

    #[Test]
    public function an_integrity_that_cannot_be_parsed_is_refused(): void
    {
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $this->fakeWidget('w', '1.0.0') + ['distIntegrity' => 'sha512-notbase64!']], ['latest' => '1.0.0']);

        $this->expectException(RegistryRefused::class);

        $this->resolve('w');
    }

    /** @return iterable<string, array{string}> */
    public static function tarballsThatLeaveTheRegistry(): iterable
    {
        yield 'another host' => ['https://evil.example/x.tgz'];
        yield 'plain http' => ['http://registry.example/x.tgz'];
        yield 'a private address' => ['http://10.0.0.5/x.tgz'];
        yield 'credentials in the url' => ['https://user:pw@registry.example/x.tgz'];
        yield 'a file url' => ['file:///etc/passwd'];
        yield 'not a url' => ['x.tgz'];
    }

    #[Test]
    #[DataProvider('tarballsThatLeaveTheRegistry')]
    public function a_tarball_url_that_leaves_the_registry_is_refused(string $url): void
    {
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $this->fakeWidget('w', '1.0.0') + ['tarballUrl' => $url]], ['latest' => '1.0.0']);

        $this->expectException(RegistryRefused::class);

        $this->resolve('w');
    }

    #[Test]
    public function a_tarball_host_the_source_lists_is_allowed_and_gets_no_token(): void
    {
        $widget = $this->fakeWidget('w', '1.0.0');
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $widget + ['tarballUrl' => 'https://cdn.example/w-1.0.0.tgz']], ['latest' => '1.0.0']);
        $registry = $this->registry(['tarball_hosts' => ['cdn.example']]);

        $this->assertSame($widget['bytes'], $registry->download($registry->resolve(PackageSpec::parse('w'))));

        Http::assertSent(fn (Request $r) => $r->url() === 'https://cdn.example/w-1.0.0.tgz' && ! $r->hasHeader('Authorization'));
        Http::assertSent(fn (Request $r) => $r->url() === self::REGISTRY.'/w' && $r->hasHeader('Authorization'));
    }

    #[Test]
    public function the_registrys_own_tarball_gets_the_token(): void
    {
        $widget = $this->fakeWidget('w', '1.0.0');
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $widget], ['latest' => '1.0.0']);
        $registry = $this->registry();

        $registry->download($registry->resolve(PackageSpec::parse('w')));

        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '.tgz') && $r->header('Authorization') === ['Bearer secret-token']);
    }

    #[Test]
    public function a_redirect_is_an_error_on_the_metadata_and_on_the_tarball(): void
    {
        Http::fake([self::REGISTRY.'/w' => Http::response('', 302, ['Location' => 'https://elsewhere.example/w'])]);
        try {
            $this->resolve('w');
            $this->fail('a redirect on the metadata should be refused');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString('redirect', strtolower($e->getMessage()));
        }

        $widget = $this->fakeWidget('w', '1.0.0');
        Http::fake([self::REGISTRY.'/w/-/w-1.0.0.tgz' => Http::response('', 302, ['Location' => 'https://elsewhere.example/x'])]);
        $registry = $this->registry();
        $package = new \WebNubs\Laravel\Registry\Remote\ResolvedPackage(
            new \WebNubs\Laravel\Registry\Remote\Source(self::REGISTRY, 'secret-token'), 'w', '1.0.0', self::REGISTRY.'/w/-/w-1.0.0.tgz',
            \WebNubs\Laravel\Integrity\Integrity::parse($widget['integrity']),
        );

        $this->expectException(RegistryRefused::class);
        $this->expectExceptionMessageMatches('/redirect/i');

        $registry->download($package);
    }

    /** @return iterable<string, array{callable(): mixed, string}> */
    public static function registriesThatFail(): iterable
    {
        yield '404' => [fn () => \Illuminate\Support\Facades\Http::response('not found', 404), '404'];
        yield '500' => [fn () => \Illuminate\Support\Facades\Http::response('boom', 500), '500'];
        yield '401' => [fn () => \Illuminate\Support\Facades\Http::response('no', 401), '401'];
        yield 'not json' => [fn () => \Illuminate\Support\Facades\Http::response('<html>hi</html>', 200), 'JSON'];
        yield 'no versions' => [fn () => \Illuminate\Support\Facades\Http::response(['name' => 'w'], 200), 'versions'];
        yield 'a version with no dist' => [fn () => \Illuminate\Support\Facades\Http::response(['versions' => ['1.0.0' => ['name' => 'w']], 'dist-tags' => ['latest' => '1.0.0']], 200), 'dist'];
        yield 'a connection error' => [function () { throw new ConnectionException('cURL error 6: could not resolve registry.example'); }, 'reach'];
    }

    #[Test]
    #[DataProvider('registriesThatFail')]
    public function a_registry_that_fails_is_refused_in_one_readable_line(callable $response, string $mentions): void
    {
        Http::fake([self::REGISTRY.'/w' => $response]);

        try {
            $this->resolve('w');
            $this->fail('the failure should be refused');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString($mentions, $e->getMessage());
            $this->assertStringContainsString('registry.example', $e->getMessage());
            $this->assertStringNotContainsString('secret-token', $e->getMessage());
            $this->assertStringNotContainsString("\n", $e->getMessage());
        }
    }

    #[Test]
    public function metadata_over_the_cap_is_refused(): void
    {
        Http::fake([self::REGISTRY.'/w' => Http::response(str_repeat('x', 500), 200)]);

        $this->expectException(RegistryRefused::class);
        $this->expectExceptionMessageMatches('/larger than|over/i');

        $this->resolve('w', $this->registry([], ['max_metadata_bytes' => 100]));
    }

    #[Test]
    public function download_returns_the_bytes(): void
    {
        $widget = $this->fakeWidget('w', '1.0.0');
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $widget], ['latest' => '1.0.0']);
        $registry = $this->registry();

        $this->assertSame($widget['bytes'], $registry->download($registry->resolve(PackageSpec::parse('w'))));
    }

    /** A package whose tarball is at `$path` on the registry, for a response a test fakes itself. */
    private function packageAt(string $path): \WebNubs\Laravel\Registry\Remote\ResolvedPackage
    {
        return new \WebNubs\Laravel\Registry\Remote\ResolvedPackage(
            new \WebNubs\Laravel\Registry\Remote\Source(self::REGISTRY, 'secret-token'), 'w', '1.0.0', self::REGISTRY.$path,
            \WebNubs\Laravel\Integrity\Integrity::ofBytes('x', HashAlgorithm::Sha512),
        );
    }

    #[Test]
    public function a_tarball_streamed_past_the_cap_is_refused(): void
    {
        Http::fake([self::REGISTRY.'/big.tgz' => fn () => Http::response(str_repeat('x', 500), 200)]);

        $this->expectException(RegistryRefused::class);
        $this->expectExceptionMessageMatches('/50-byte/');

        $this->registry([], ['max_archive_bytes' => 50])->download($this->packageAt('/big.tgz'));
    }

    #[Test]
    public function a_tarball_that_declares_a_size_over_the_cap_is_refused(): void
    {
        Http::fake([self::REGISTRY.'/declared.tgz' => fn () => Http::response('tiny', 200, ['Content-Length' => '99999999'])]);

        $this->expectException(RegistryRefused::class);

        $this->registry()->download($this->packageAt('/declared.tgz'));
    }

    #[Test]
    public function a_tarball_that_is_not_200_is_refused(): void
    {
        Http::fake([self::REGISTRY.'/gone.tgz' => fn () => Http::response('gone', 404)]);

        $this->expectException(RegistryRefused::class);
        $this->expectExceptionMessageMatches('/404/');

        $this->registry()->download($this->packageAt('/gone.tgz'));
    }

    #[Test]
    public function the_latest_version_is_the_latest_tag_or_null(): void
    {
        $this->fakeRegistry(self::REGISTRY, 'w', ['1.0.0' => $this->fakeWidget('w', '1.0.0'), '2.0.0' => $this->fakeWidget('w', '2.0.0')], ['latest' => '2.0.0']);
        $this->assertSame('2.0.0', $this->registry()->latestVersion(self::REGISTRY, 'w'));

        $this->fakeRegistry(self::REGISTRY, 'v', ['1.0.0' => $this->fakeWidget('v', '1.0.0')], []);
        $this->assertNull($this->registry()->latestVersion(self::REGISTRY, 'v'));
    }

    #[Test]
    public function the_container_builds_the_registry_from_the_hosts_config(): void
    {
        config(['webnubs.sources.default' => ['url' => 'https://configured.example', 'token' => null, 'tarball_hosts' => []]]);
        $this->fakeRegistry('https://configured.example', 'w', ['1.0.0' => $this->fakeWidget('w', '1.0.0')], ['latest' => '1.0.0']);

        $package = $this->app->make(PackageRegistry::class)->resolve(PackageSpec::parse('w'));

        $this->assertSame('https://configured.example', $package->source->url);
    }

    #[Test]
    public function a_connection_failure_message_stops_before_the_internals(): void
    {
        Http::fake([self::REGISTRY.'/w' => function () {
            throw new ConnectionException('Error creating resource: [message] fopen(https://registry.example/w): Failed to open stream: Connection refused; [file] /vendor/guzzle/StreamHandler.php [line] 331');
        }]);

        try {
            $this->resolve('w');
            $this->fail('the failure should be refused');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString('Connection refused', $e->getMessage());
            $this->assertStringNotContainsString('[file]', $e->getMessage());
            $this->assertStringNotContainsString('StreamHandler', $e->getMessage());
        }
    }

    /**
     * A real response body is read lazily, after the request returns, so a body that breaks or crawls
     * shows up only there. Laravel's fake reads a body eagerly, so these drive the reading step with
     * the stream a socket would give.
     *
     * @return string what the step returned, or throws
     */
    private function readBody(\Psr\Http\Message\StreamInterface $body, float $deadline, ?PackageRegistry $registry = null): string
    {
        $registry ??= $this->registry([], ['http_timeout' => 1]);
        $method = new \ReflectionMethod($registry, 'read');

        return $method->invoke($registry, new \WebNubs\Laravel\Registry\Remote\Source(self::REGISTRY), $body, 1024 * 1024, 'the metadata', $deadline);
    }

    #[Test]
    public function a_body_that_fails_part_way_is_refused_in_one_readable_line(): void
    {
        $broken = new \GuzzleHttp\Psr7\PumpStream(function () {
            throw new \RuntimeException('Response body ended before the declared Content-Length was reached');
        });

        try {
            $this->readBody($broken, microtime(true) + 5);
            $this->fail('a broken body should be refused');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString('registry.example', $e->getMessage());
            $this->assertStringContainsString('part way', $e->getMessage());
            $this->assertStringContainsString('Content-Length', $e->getMessage());
        }
    }

    #[Test]
    public function the_timeout_bounds_the_body_as_well_as_the_headers(): void
    {
        // A socket returns what has arrived, one byte at a time here, however much is asked for.
        $trickle = new class implements \Psr\Http\Message\StreamInterface
        {
            public function read(int $length): string
            {
                usleep(300_000);

                return 'x';
            }

            public function eof(): bool { return false; }

            public function close(): void {}

            public function detach() { return null; }

            public function getSize(): ?int { return null; }

            public function tell(): int { return 0; }

            public function isSeekable(): bool { return false; }

            public function seek(int $offset, int $whence = SEEK_SET): void {}

            public function rewind(): void {}

            public function isWritable(): bool { return false; }

            public function write(string $string): int { return 0; }

            public function isReadable(): bool { return true; }

            public function getContents(): string { return ''; }

            public function getMetadata(?string $key = null) { return null; }

            public function __toString(): string { return ''; }
        };

        $started = microtime(true);
        try {
            $this->readBody($trickle, microtime(true) + 0.5);
            $this->fail('a body that trickles past the deadline should be refused');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString('1-second limit', $e->getMessage());
        }
        $this->assertLessThan(2.0, microtime(true) - $started);
    }

    #[Test]
    public function a_body_inside_the_deadline_and_the_cap_is_returned(): void
    {
        $this->assertSame('hello', $this->readBody(\GuzzleHttp\Psr7\Utils::streamFor('hello'), microtime(true) + 5));
    }
}
