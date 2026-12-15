<?php

namespace WebNubs\Laravel\Registry\Remote;

use Illuminate\Http\Client\Factory;
use Psr\Http\Message\StreamInterface;
use Throwable;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;

/**
 * Speaks npm's registry protocol, which is plain HTTP and JSON, so a host with no Node can use it.
 *
 * Every byte this reads comes from a URL a remote server named, so each request is held to the
 * same rules: https (or a loopback host), no redirects, timeouts, and a size cap enforced while the
 * body streams. A tarball must be served from the registry's own host or one the source lists. The
 * source's token goes only to its own origin, never to a listed tarball host.
 */
final class PackageRegistry
{
    private const ABBREVIATED = 'application/vnd.npm.install-v1+json';

    /** @param array<string, mixed> $config the `webnubs.registry` array */
    public function __construct(
        private readonly Sources $sources,
        private readonly Factory $http,
        private readonly array $config,
    ) {}

    /** @throws RegistryRefused */
    public function resolve(PackageSpec $spec, ?string $registry = null): ResolvedPackage
    {
        $source = $this->sources->for($spec, $registry);
        $metadata = $this->metadata($source, $spec->encodedName());

        $version = $spec->selector;
        if (! $spec->isExactVersion()) {
            $version = $metadata['dist-tags'][$spec->selector] ?? null;
            if (! is_string($version)) {
                throw $this->refused($source, "has no \"{$spec->selector}\" tag for {$spec->name}");
            }
        }

        $dist = $metadata['versions'][$version]['dist'] ?? null;
        if (! isset($metadata['versions'][$version])) {
            throw $this->refused($source, "has no version {$version} of {$spec->name}");
        }
        if (! is_array($dist) || ! is_string($dist['tarball'] ?? null)) {
            throw $this->refused($source, "lists {$spec->name}@{$version} with no dist.tarball");
        }

        return new ResolvedPackage(
            $source, $spec->name, $version,
            $this->tarballUrl($source, $dist['tarball'], "{$spec->name}@{$version}"),
            $this->integrity($source, $dist, "{$spec->name}@{$version}"),
        );
    }

    /** The version the registry's `latest` tag names, or null when it has none. */
    public function latestVersion(string $registry, string $package): ?string
    {
        $spec = PackageSpec::parse($package);
        $latest = $this->metadata($this->sources->for($spec, $registry), $spec->encodedName())['dist-tags']['latest'] ?? null;

        return is_string($latest) ? $latest : null;
    }

    /** The tarball's bytes. The caller checks them against the hash the admin approved. */
    public function download(ResolvedPackage $package): string
    {
        return $this->fetch($package->source, $package->tarballUrl, (int) $this->config['max_archive_bytes'], 'the tarball for '.$package->spec());
    }

    /** @return array{dist-tags: array<string, mixed>, versions: array<string, mixed>} */
    private function metadata(Source $source, string $encodedName): array
    {
        $body = $this->fetch($source, $source->url.'/'.$encodedName, (int) $this->config['max_metadata_bytes'], 'the metadata', ['Accept' => self::ABBREVIATED]);

        $json = json_decode($body, true);
        if (! is_array($json)) {
            throw $this->refused($source, 'answered with something that is not JSON');
        }
        if (! is_array($json['versions'] ?? null)) {
            throw $this->refused($source, 'answered with metadata that lists no versions');
        }

        return ['dist-tags' => is_array($json['dist-tags'] ?? null) ? $json['dist-tags'] : [], 'versions' => $json['versions']];
    }

    /** @param array<string, string> $headers */
    private function fetch(Source $source, string $url, int $cap, string $what, array $headers = []): string
    {
        // A streamed body is read after the request returns, where Guzzle's timeout no longer reaches.
        // So the whole fetch gets a deadline of its own, checked as the body is read, and a silent
        // stall in one read is cut short by read_timeout.
        $timeout = (int) $this->config['http_timeout'];
        $deadline = microtime(true) + $timeout;
        $request = $this->http->withHeaders($headers)
            ->timeout($timeout)
            ->connectTimeout((int) $this->config['http_connect_timeout'])
            ->withOptions(['allow_redirects' => false, 'stream' => true, 'read_timeout' => $timeout]);
        if ($source->token !== null && Source::originOf($url) === $source->origin()) {
            $request = $request->withToken($source->token);
        }

        try {
            $response = $request->get($url);
        } catch (Throwable $e) {
            throw $this->refused($source, "could not be reached for {$what} (".$this->short($e).')', $e);
        }

        $status = $response->status();
        if ($status >= 300 && $status < 400) {
            throw $this->refused($source, "redirected {$what}, and a redirect is not followed");
        }
        if ($status !== 200) {
            throw $this->refused($source, "answered {$status} for {$what}");
        }

        $declared = $response->header('Content-Length');
        if ($declared !== '' && ctype_digit($declared) && (int) $declared > $cap) {
            throw $this->refused($source, "sent {$what} larger than the {$cap}-byte limit");
        }

        return $this->read($source, $response->toPsrResponse()->getBody(), $cap, $what, $deadline);
    }

    /** Reads the body in chunks, within the deadline and the cap. A body that breaks part way is a refusal, not an exception. */
    private function read(Source $source, StreamInterface $body, int $cap, string $what, float $deadline): string
    {
        $bytes = '';
        try {
            while (! $body->eof()) {
                if (microtime(true) > $deadline) {
                    $body->close();
                    throw $this->refused($source, "took longer than the {$this->config['http_timeout']}-second limit to send {$what}");
                }
                $bytes .= $body->read(8192);
                if (strlen($bytes) > $cap) {
                    $body->close();
                    throw $this->refused($source, "sent {$what} larger than the {$cap}-byte limit");
                }
            }
        } catch (RegistryRefused $e) {
            throw $e;
        } catch (\RuntimeException $e) {
            throw $this->refused($source, "stopped sending {$what} part way (".$this->short($e).')', $e);
        }

        return $bytes;
    }

    /** A tarball is served from the registry's host or one the source lists, over https, and says who it is. */
    private function tarballUrl(Source $source, string $url, string $what): string
    {
        try {
            $checked = Sources::checked($url);
        } catch (RegistryRefused) {
            throw $this->refused($source, "names a tarball for {$what} that is not an https URL without credentials");
        }

        $host = strtolower((string) parse_url($checked, PHP_URL_HOST));
        $allowed = [$source->host(), ...array_map('strtolower', $source->tarballHosts)];
        if (! in_array($host, $allowed, true)) {
            throw $this->refused($source, "names a tarball for {$what} on {$host}, which is not the registry's host or one listed for it");
        }

        return $url;
    }

    /** @param array<string, mixed> $dist */
    private function integrity(Source $source, array $dist, string $what): Integrity
    {
        $listed = is_string($dist['integrity'] ?? null) ? preg_split('/\s+/', trim($dist['integrity']), -1, PREG_SPLIT_NO_EMPTY) : [];
        if ($listed === []) {
            throw $this->refused($source, "lists {$what} with no integrity, only a sha1 shasum, which this host does not accept");
        }

        $best = null;
        $unsupported = false;
        foreach ($listed as $value) {
            try {
                $integrity = Integrity::parse($value);
            } catch (UnsupportedHashAlgorithm) {
                $unsupported = true;

                continue;
            } catch (\Throwable) {
                continue;
            }
            if ($best === null || self::strength($integrity->algorithm) > self::strength($best->algorithm)) {
                $best = $integrity;
            }
        }
        if ($best === null) {
            throw $this->refused($source, $unsupported
                ? "lists {$what} with an integrity this host does not accept (sha256, sha384 and sha512 are)"
                : "lists {$what} with an integrity that cannot be read");
        }

        return $best;
    }

    private static function strength(HashAlgorithm $algorithm): int
    {
        return $algorithm->digestBytes();
    }

    private function refused(Source $source, string $what, ?Throwable $previous = null): RegistryRefused
    {
        return new RegistryRefused("The registry at {$source->host()} {$what}.", 0, $previous);
    }

    /** The first sentence of a transport error, without the file and line a stream handler appends. */
    private function short(Throwable $e): string
    {
        $message = (string) preg_replace('/\s+/', ' ', $e->getMessage());

        return substr(trim((string) (preg_split('/\s*(?:;|\[file\])/', $message)[0] ?? '')), 0, 160);
    }
}
