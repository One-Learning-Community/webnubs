<?php

namespace App\Grout\Viewer;

use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Runtime\RuntimeManifest;
use App\Grout\Runtime\RuntimeNotBuilt;
use Illuminate\Support\Facades\Log;

/**
 * The page's import map (MODULE-023): every bare specifier a widget
 * externalises, mapped to the host-provided module that satisfies it, at a
 * pinned immutable URL under the active runtime build (`runtime/<build>/`).
 *
 * Two more entries belong to the host page itself: `@webnubs/viewer` (the
 * build's `viewer.js`) and `grout-host/adapter` (`adapter.js?v=<digest>`).
 * `boot.js` imports both by these bare names, so the map is the one place a
 * URL is chosen, and it always carries the build digest or `?v=`. Both keys
 * are bare, so they cannot match the viewer's `blob:` widget imports, and
 * adding them grants a widget nothing it could not already import by
 * same-origin URL.
 *
 * The specifiers and files come from the build's own runtime.json (@webnubs/host-runtime), so the
 * map describes the bytes published under that build and nothing kept beside them.
 *
 * Entries are TOP-LEVEL `imports`, never `scopes`. A widget module is
 * imported from a blob: URL, which has an opaque path, so a `scopes` key will
 * never match it. The same opacity is why a widget cannot import a sibling by
 * relative path (F-02).
 */
final class ImportMap
{
    /**
     * The build this map describes, read once. RuntimeBuilds::active() re-reads the record on every
     * call, so a page that asked twice could take its URLs from one build and its hashes from the
     * next, if grout:runtime activated a build mid-render; every changed file would then fail.
     */
    private ?string $build = null;

    private ?RuntimeManifest $manifest = null;

    public function __construct(
        private readonly string $publicPath,
        private readonly RuntimeBuilds $runtime,
        private readonly HostAsset $assets,
        private readonly SubresourceIntegrity $integrity,
    ) {}

    private function build(): string
    {
        return $this->build ??= $this->runtime->active();
    }

    /**
     * The active build's runtime.json, read once with the build. A build published before the
     * runtime came from @webnubs/host-runtime has none, and is no build a page can use.
     *
     * @throws RuntimeNotBuilt
     */
    private function manifest(): RuntimeManifest
    {
        if ($this->manifest !== null) {
            return $this->manifest;
        }
        try {
            return $this->manifest = RuntimeManifest::fromFile($this->runtime->fileOf($this->build(), 'runtime.json'));
        } catch (\RuntimeException $e) {
            throw new RuntimeNotBuilt("the active build has no usable runtime.json: {$e->getMessage()}");
        }
    }

    private function buildUrl(string $file): string
    {
        return asset("{$this->publicPath}/{$this->runtime->runtimeDir()}/{$this->build()}/{$file}");
    }

    /**
     * The page's import map, with SHA-384 integrity for every module it maps (INTEGRITY-004).
     * Defense in depth: a browser without import-map integrity ignores the key and loads anyway
     * (INTEGRITY-005). Widget modules are not here; the viewer verifies them itself.
     *
     * @return array{imports: array<string, string>, integrity: array<string, string>}
     *
     * @throws RuntimeNotBuilt there is no active build; no partial map is ever produced
     */
    public function toArray(): array
    {
        $manifest = $this->manifest();
        $imports = [];
        foreach ($manifest->imports() as $specifier => $file) {
            $imports[$specifier] = $this->buildUrl($file);
        }
        $imports['@webnubs/viewer'] = $this->buildUrl($manifest->viewer());
        $imports['grout-host/adapter'] = $this->assets->url('adapter.js');

        // Every module file of the build, the shared chunks included: a mapped module imports its
        // chunks by relative URL, and a URL with no key of its own loads unchecked. An opt-in set's
        // files (maths) are not mapped here, so they get no entry; grout-embed.js is loaded by the
        // embedding page, not through this map.
        $skip = [...$manifest->optionalFiles(), 'grout-embed.js'];
        $integrity = [];
        $mapped = [...array_values($manifest->imports()), $manifest->viewer()];
        foreach (array_unique([...$mapped, ...$this->runtime->moduleFilesOf($this->build())]) as $file) {
            if (! in_array($file, $skip, true)) {
                $this->addIntegrity($integrity, $this->buildUrl($file), $file);
            }
        }
        $integrity[$imports['grout-host/adapter']] = $this->assets->integrity('adapter.js');

        return ['imports' => $imports, 'integrity' => $integrity];
    }

    /** The frame document's map: the page's, plus the port adapter only a frame imports. */
    public function forFrame(): array
    {
        $map = $this->toArray();
        $map['imports']['grout-host/port-adapter'] = $this->assets->url('port-adapter.js');
        $map['integrity'][$map['imports']['grout-host/port-adapter']] = $this->assets->integrity('port-adapter.js');

        return $map;
    }

    /** A file of the active runtime build, by URL (grout-embed.js). */
    public function runtimeAsset(string $file): string
    {
        return $this->buildUrl($file);
    }

    /** SHA-384 integrity of a file of the active runtime build, or null if it is not there. */
    public function runtimeAssetIntegrity(string $file): ?string
    {
        return $this->integrity->forFile($this->runtime->fileOf($this->build(), $file));
    }

    /**
     * A runtime file that cannot be read gets no integrity entry and a log line, never a failed
     * page: integrity is defense in depth, the active build is published by one atomic rename, and
     * a missing file already fails its own load in the browser, loudly.
     *
     * @param  array<string, string>  $integrity
     */
    private function addIntegrity(array &$integrity, string $url, string $file): void
    {
        $value = $this->runtimeAssetIntegrity($file);
        if ($value === null) {
            Log::warning("[grout-host] no integrity for {$url}: the active runtime build has no {$file}.");

            return;
        }
        $integrity[$url] = $value;
    }
}
