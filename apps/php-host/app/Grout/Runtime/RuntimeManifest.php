<?php

namespace App\Grout\Runtime;

use JsonException;
use RuntimeException;

/**
 * `runtime.json` from @webnubs/host-runtime: what the prebuilt runtime holds. The specifier each
 * file satisfies, the viewer's file, every module file with its sha384 integrity, the substrate
 * versions this host declares (MODULE-003, MODULE-004), and the opt-in sets a page maps only when
 * it asks for them.
 *
 * Read from the build it describes (`runtime/<build>/runtime.json`), so the import map and the
 * substrate claim always describe the bytes actually published, never a table kept beside them.
 */
final readonly class RuntimeManifest
{
    /** The runtime.json shape this host reads. A later shape is refused rather than half-understood. */
    public const FORMAT = 1;

    /** A file the runtime ships: a plain module name, never a path. */
    private const FILE_NAME = '/^[A-Za-z0-9][A-Za-z0-9._-]*\.js$/';

    /**
     * @param  array<string, string>  $imports
     * @param  array<string, string>  $files
     * @param  list<array{specifier: string, range: string, lowest: string, highest: string}>  $substrates
     * @param  array<string, array<string, string>>  $optional
     */
    private function __construct(
        private string $build,
        private array $imports,
        private string $viewer,
        private array $files,
        private array $substrates,
        private array $optional,
    ) {}

    /** @throws RuntimeException the file is missing, not JSON, or not in the package's shape */
    public static function fromFile(string $path): self
    {
        $bytes = @file_get_contents($path);
        if ($bytes === false) {
            throw new RuntimeException("No runtime.json at \"{$path}\".");
        }
        try {
            $json = json_decode($bytes, true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new RuntimeException("runtime.json is not JSON: {$e->getMessage()}");
        }
        if (! is_array($json)) {
            throw new RuntimeException('runtime.json is not an object.');
        }

        if (($json['format'] ?? null) !== self::FORMAT) {
            throw new RuntimeException('runtime.json is format '.json_encode($json['format'] ?? null).'; this host reads format '.self::FORMAT.'.');
        }
        if (! is_string($json['build'] ?? null) || preg_match('/^[0-9a-f]{16}$/', $json['build']) !== 1) {
            throw new RuntimeException('runtime.json has no "build" digest of 16 hex characters.');
        }

        $imports = self::stringMap($json, 'imports');
        $files = self::stringMap($json, 'files');
        if (! is_string($json['viewer'] ?? null)) {
            throw new RuntimeException('runtime.json has no "viewer" file name.');
        }
        $viewer = $json['viewer'];

        $substrates = [];
        foreach (is_array($json['substrates'] ?? null) ? $json['substrates'] : throw new RuntimeException('runtime.json has no "substrates" list.') as $claim) {
            if (! is_array($claim) || ! is_string($claim['specifier'] ?? null) || ! is_string($claim['range'] ?? null)
                || ! is_string($claim['lowest'] ?? null) || ! is_string($claim['highest'] ?? null)) {
                throw new RuntimeException('runtime.json has a "substrates" entry without specifier, range, lowest and highest.');
            }
            $substrates[] = ['specifier' => $claim['specifier'], 'range' => $claim['range'], 'lowest' => $claim['lowest'], 'highest' => $claim['highest']];
        }

        $optional = [];
        foreach (is_array($json['optional'] ?? null) ? $json['optional'] : throw new RuntimeException('runtime.json has no "optional" object.') as $set => $entry) {
            $optional[(string) $set] = self::stringMap(is_array($entry) ? $entry : [], "optional.{$set}.imports", 'imports');
        }

        $named = [...array_keys($files), ...array_values($imports), $viewer];
        foreach ($optional as $setImports) {
            array_push($named, ...array_values($setImports));
        }
        foreach ($named as $file) {
            if (preg_match(self::FILE_NAME, $file) !== 1) {
                throw new RuntimeException("runtime.json names \"{$file}\", which is not a plain module file name.");
            }
        }

        foreach ([...array_values($imports), $viewer] as $file) {
            if (! array_key_exists($file, $files)) {
                throw new RuntimeException("runtime.json maps \"{$file}\" but does not list it in \"files\".");
            }
        }

        return new self($json['build'], $imports, $viewer, $files, $substrates, $optional);
    }

    /** @return array<string, string> specifier => file */
    public function imports(): array
    {
        return $this->imports;
    }

    public function viewer(): string
    {
        return $this->viewer;
    }

    /** @return array<string, string> file => sha384 integrity */
    public function files(): array
    {
        return $this->files;
    }

    /** @return list<array{specifier: string, range: string, lowest: string, highest: string}> */
    public function substrates(): array
    {
        return $this->substrates;
    }

    /** @return list<string> the files only an opt-in set maps, which a default page leaves out */
    public function optionalFiles(): array
    {
        $files = [];
        foreach ($this->optional as $imports) {
            array_push($files, ...array_values($imports));
        }

        return array_values(array_unique($files));
    }

    /**
     * Check `$dir` holds exactly what runtime.json describes: each listed module with the bytes its
     * integrity names, and nothing else, which the build digest over the whole set checks.
     *
     * @param  list<string>  $alsoAllowed  files the host has added itself, left out of the digest
     *
     * @throws RuntimeException naming the first file that does not match
     */
    public function verify(string $dir, array $alsoAllowed = []): void
    {
        foreach ($this->files as $file => $integrity) {
            $path = "{$dir}/{$file}";
            if (! is_file($path)) {
                throw new RuntimeException("The runtime lists {$file} but it is not there.");
            }
            [$algorithm, $expected] = explode('-', $integrity, 2) + [1 => ''];
            if ($algorithm !== 'sha384') {
                throw new RuntimeException("The runtime lists {$file} with a {$algorithm} digest; only sha384 is accepted.");
            }
            if (! hash_equals($expected, base64_encode((string) hash_file('sha384', $path, true)))) {
                throw new RuntimeException("{$file} does not match the integrity runtime.json gives it.");
            }
        }
        foreach (glob("{$dir}/*.js") ?: [] as $path) {
            $file = basename($path);
            if (! array_key_exists($file, $this->files) && ! in_array($file, $alsoAllowed, true)) {
                throw new RuntimeException("{$file} is in the runtime but runtime.json does not list it.");
            }
        }
        // Every other file, of any kind at any depth (source maps, a stray page, a subdirectory), is
        // held by the build digest over the whole set: one byte added, changed or removed anywhere
        // changes it.
        $actual = RuntimeBuilds::treeDigest($dir, ['runtime.json', ...$alsoAllowed]);
        if ($actual !== $this->build) {
            throw new RuntimeException("The runtime's files do not match runtime.json's build {$this->build} (they digest to {$actual}): a file was added, changed or removed.");
        }
    }

    /**
     * @param  array<mixed>  $json
     * @return array<string, string>
     */
    private static function stringMap(array $json, string $name, ?string $key = null): array
    {
        $value = $json[$key ?? $name] ?? null;
        if (! is_array($value) || $value === []) {
            throw new RuntimeException("runtime.json has no \"{$name}\" object.");
        }
        foreach ($value as $k => $v) {
            if (! is_string($k) || ! is_string($v)) {
                throw new RuntimeException("runtime.json's \"{$name}\" maps something that is not a string.");
            }
        }

        return $value;
    }
}
