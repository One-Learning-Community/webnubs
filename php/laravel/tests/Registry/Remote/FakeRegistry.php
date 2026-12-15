<?php

namespace Tests\Registry\Remote;

use Illuminate\Support\Facades\Http;
use Tests\Support\TarBuilder;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;

/**
 * Builds real widget tarballs, the kind `pnpm pack` makes, so a test can serve them from a fake
 * registry and install them for real.
 */
trait FakeRegistry
{
    /**
     * A widget tarball for `$name` at `$version`: a grout.json, one module and a package.json.
     *
     * @param  array{descriptorName?: string, packageVersion?: string, externals?: list<string>, formSchema?: string}  $over
     *                                                                                                     `descriptorName` lets a package carry a descriptor named for another widget;
     *                                                                                                     `packageVersion` lets its package.json disagree with the version it is served under;
     *                                                                                                     `formSchema` is the bytes of a form-schema.json the tarball carries.
     * @return array{bytes: string, integrity: string}
     */
    protected function fakeWidget(string $name, string $version, array $over = []): array
    {
        $widget = $over['descriptorName'] ?? $name;
        $module = 'dist/'.trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower($widget)), '-').'.js';

        $tar = TarBuilder::new()->dir('package/')
            ->file('package/grout.json', (string) json_encode([
                'descriptorVersion' => 1,
                'name' => $widget,
                'title' => 'Widget '.$widget,
                'module' => $module,
                'externals' => $over['externals'] ?? [],
                ...(isset($over['formSchema']) ? ['formSchema' => 'form-schema.json'] : []),
            ], JSON_UNESCAPED_SLASHES))
            ->file("package/{$module}", "export const widget = '{$widget}@{$version}';")
            ->file('package/package.json', (string) json_encode(['name' => $name, 'version' => $over['packageVersion'] ?? $version]));
        if (isset($over['formSchema'])) {
            $tar->file('package/form-schema.json', $over['formSchema']);
        }
        $bytes = $tar->gz();

        return ['bytes' => $bytes, 'integrity' => Integrity::ofBytes($bytes, HashAlgorithm::Sha512)->toSri()];
    }

    /**
     * Fakes a registry: the abbreviated metadata for `$name` and a tarball per version.
     *
     * `$versions` maps a version to a `fakeWidget()` result, which may also carry `tarballUrl`,
     * `distIntegrity` (the exact `dist.integrity` string) or `dist` (extra or replacing `dist` keys).
     *
     * @param  array<string, array<string, mixed>>  $versions
     * @param  array<string, string>  $tags
     * @return array{metadataUrl: string, tarballUrls: array<string, string>}
     */
    protected function fakeRegistry(string $registryUrl, string $name, array $versions, array $tags = ['latest' => null]): array
    {
        $metadata = ['name' => $name, 'dist-tags' => array_filter($tags), 'versions' => []];
        $stubs = [];
        $urls = [];
        foreach ($versions as $version => $widget) {
            $tarball = $widget['tarballUrl'] ?? rtrim($registryUrl, '/').'/'.$name.'/-/'.basename($name)."-{$version}.tgz";
            $dist = ['tarball' => $tarball, 'integrity' => $widget['distIntegrity'] ?? $widget['integrity']];
            $metadata['versions'][$version] = ['name' => $name, 'version' => $version, 'dist' => array_replace($dist, $widget['dist'] ?? [])];
            $bytes = $widget['bytes'];
            $stubs[$tarball] = fn () => Http::response($bytes, 200); // a fresh body per request: a stream reads once
            $urls[$version] = $tarball;
        }
        $metadataUrl = rtrim($registryUrl, '/').'/'.str_replace('/', '%2F', $name);
        Http::fake([$metadataUrl => fn () => Http::response($metadata, 200)] + $stubs);

        return ['metadataUrl' => $metadataUrl, 'tarballUrls' => $urls];
    }
}
