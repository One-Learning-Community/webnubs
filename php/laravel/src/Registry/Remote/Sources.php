<?php

namespace WebNubs\Laravel\Registry\Remote;

/**
 * Which registry a package is asked of, from `webnubs.sources`: a source per package scope (as an
 * `.npmrc` maps `@scope:registry`), and a default.
 *
 * A registry given for one run replaces the configured one. It keeps a token only when its origin
 * (scheme, host and port) is exactly a configured source's own, so a token is never sent to a
 * registry the host did not give it for. Every URL must be https, or plain http on a loopback host
 * (a registry run locally), and may carry no credentials.
 */
final class Sources
{
    /** @param array{default: array<string, mixed>, scopes?: array<string, array<string, mixed>>} $config */
    public function __construct(private readonly array $config) {}

    /** @throws RegistryRefused */
    public function for(PackageSpec $spec, ?string $registryOverride = null): Source
    {
        $scope = $spec->scope();
        $configured = ($scope !== null ? ($this->config['scopes'][$scope] ?? null) : null) ?? $this->config['default'];

        if ($registryOverride === null) {
            return self::source($configured);
        }

        $url = self::checked($registryOverride);
        $own = [];
        foreach ([$configured, $this->config['default'], ...array_values($this->config['scopes'] ?? [])] as $candidate) {
            if (is_string($candidate['url'] ?? null) && Source::originOf(rtrim($candidate['url'], '/')) === Source::originOf($url)) {
                $own = $candidate;
                break;
            }
        }

        return new Source($url, self::token($own), self::hosts($own));
    }

    /** @param array<string, mixed> $config */
    private static function source(array $config): Source
    {
        return new Source(self::checked((string) ($config['url'] ?? '')), self::token($config), self::hosts($config));
    }

    /** @param array<string, mixed> $config */
    private static function token(array $config): ?string
    {
        $token = $config['token'] ?? null;

        return is_string($token) && $token !== '' ? $token : null;
    }

    /**
     * @param  array<string, mixed>  $config
     * @return list<string>
     */
    private static function hosts(array $config): array
    {
        return array_values(array_map('strval', (array) ($config['tarball_hosts'] ?? [])));
    }

    /**
     * A URL that meets the rules above, without its trailing slash. Also what a tarball URL is held to.
     *
     * @throws RegistryRefused
     */
    public static function checked(string $url): string
    {
        $parts = parse_url($url);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower((string) ($parts['host'] ?? ''));
        $shown = '"'.addcslashes(substr(preg_replace('#//[^/@]*@#', '//', $url) ?? '', 0, 200), "\0..\37").'"';

        if ($parts === false || $host === '' || ! in_array($scheme, ['https', 'http'], true)) {
            throw new RegistryRefused("{$shown} is not a registry URL. Give an https:// address.");
        }
        if (isset($parts['user']) || isset($parts['pass'])) {
            throw new RegistryRefused('A registry URL may not carry a user name or password. Give the token in the host configuration.');
        }
        if (isset($parts['query']) || isset($parts['fragment'])) {
            throw new RegistryRefused("{$shown} may not carry a query or a fragment.");
        }
        if ($scheme === 'http' && ! self::isLoopback($host)) {
            throw new RegistryRefused("{$shown} is plain http. A registry must be https, except one running on this machine.");
        }

        return rtrim($url, '/');
    }

    private static function isLoopback(string $host): bool
    {
        return $host === 'localhost'
            || $host === '[::1]'
            || (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false && str_starts_with($host, '127.'));
    }
}
