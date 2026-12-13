<?php

namespace WebNubs\Laravel\Delivery\Prebuilt;

use JsonException;

/**
 * `runtime.json` or `player.json`, format 1: what a prebuilt set holds. Parsing refuses an unknown
 * format and any file name that is not a plain module name, so no name read here can walk out of
 * the folder the set is placed in.
 *
 * `files` lists the `.js` files only, with their sha384 integrity. Source maps sit beside them
 * unlisted and are held by `build`, the tree digest over the whole set.
 */
final readonly class SetManifest
{
    public const FORMAT = 1;

    /** A file the set ships: a plain module name, never a path. */
    private const FILE_NAME = '/^[A-Za-z0-9][A-Za-z0-9._-]*\.js$/D';

    private const BUILD = '/^[0-9a-f]{16}$/D';

    /**
     * @param  array<string, string>  $imports  specifier => file
     * @param  array<string, string>  $files  file => sha384 integrity
     * @param  list<string>  $externals  player only: the specifiers it needs the runtime to supply
     * @param  array<string, array<string, string>>  $optional  runtime only
     * @param  list<array<string, mixed>>  $substrates  runtime only
     * @param  array<string, mixed>  $document  the manifest as read, kept for the record
     */
    private function __construct(
        public SetKind $kind,
        public string $build,
        public array $imports,
        public array $files,
        public array $externals,
        public ?int $dataFormat,
        public ?string $viewer,
        public ?string $boot,
        public ?string $frameBoot,
        public array $optional,
        public array $substrates,
        public array $document,
    ) {}

    /** @throws PrebuiltSetRefused */
    public static function fromJson(SetKind $kind, string $json): self
    {
        try {
            $document = json_decode($json, true, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new PrebuiltSetRefused("{$kind->manifestFile()} is not JSON: {$e->getMessage()}");
        }

        return self::fromArray($kind, is_array($document) ? $document : throw new PrebuiltSetRefused("{$kind->manifestFile()} is not an object."));
    }

    /**
     * @param  array<mixed>  $json
     *
     * @throws PrebuiltSetRefused
     */
    public static function fromArray(SetKind $kind, array $json): self
    {
        $name = $kind->manifestFile();

        if (($json['format'] ?? null) !== self::FORMAT) {
            throw new PrebuiltSetRefused("{$name} is format ".json_encode($json['format'] ?? null).'; this host reads format '.self::FORMAT.'.');
        }
        if (! is_string($json['build'] ?? null) || preg_match(self::BUILD, $json['build']) !== 1) {
            throw new PrebuiltSetRefused("{$name} has no \"build\" digest of 16 hex characters.");
        }

        $imports = self::stringMap($json, 'imports', $name, allowEmpty: false);
        $files = self::stringMap($json, 'files', $name, allowEmpty: false);

        $externals = [];
        $dataFormat = $viewer = $boot = $frameBoot = null;
        $optional = $substrates = [];

        if ($kind === SetKind::Player) {
            if (! is_int($json['dataFormat'] ?? null)) {
                throw new PrebuiltSetRefused("{$name} has no integer \"dataFormat\".");
            }
            $dataFormat = $json['dataFormat'];
            foreach (['boot', 'frameBoot'] as $key) {
                if (! is_string($json[$key] ?? null)) {
                    throw new PrebuiltSetRefused("{$name} has no \"{$key}\" file name.");
                }
            }
            [$boot, $frameBoot] = [$json['boot'], $json['frameBoot']];

            $list = $json['externals'] ?? null;
            if (! is_array($list) || ! array_is_list($list) || array_filter($list, fn ($v) => ! is_string($v) || $v === '') !== []) {
                throw new PrebuiltSetRefused("{$name} has no \"externals\" list of specifiers.");
            }
            $externals = $list;
        } else {
            if (! is_string($json['viewer'] ?? null)) {
                throw new PrebuiltSetRefused("{$name} has no \"viewer\" file name.");
            }
            $viewer = $json['viewer'];

            if (! is_array($json['substrates'] ?? null)) {
                throw new PrebuiltSetRefused("{$name} has no \"substrates\" list.");
            }
            $substrates = array_values($json['substrates']);

            if (! is_array($json['optional'] ?? null)) {
                throw new PrebuiltSetRefused("{$name} has no \"optional\" object.");
            }
            foreach ($json['optional'] as $set => $entry) {
                $optional[(string) $set] = self::stringMap(is_array($entry) ? $entry : [], "optional.{$set}.imports", $name, 'imports', allowEmpty: false);
            }
        }

        $named = [...array_keys($files), ...array_values($imports), $viewer, $boot, $frameBoot];
        foreach ($optional as $setImports) {
            array_push($named, ...array_values($setImports));
        }
        foreach ($named as $file) {
            if ($file !== null && preg_match(self::FILE_NAME, $file) !== 1) {
                throw new PrebuiltSetRefused("{$name} names \"{$file}\", which is not a plain module file name.");
            }
        }

        $mapped = [...array_values($imports), $viewer, $boot, $frameBoot];
        foreach ($optional as $setImports) {
            array_push($mapped, ...array_values($setImports));
        }
        foreach ($mapped as $file) {
            if ($file !== null && ! array_key_exists($file, $files)) {
                throw new PrebuiltSetRefused("{$name} maps \"{$file}\" but does not list it in \"files\".");
            }
        }

        return new self($kind, $json['build'], $imports, $files, $externals, $dataFormat, $viewer, $boot, $frameBoot, $optional, $substrates, $json);
    }

    /**
     * Runtime: the specifiers a widget may import from it. The `viewer` file is mapped under
     * `@webnubs/viewer`, which is what the player and a widget's externals name it by.
     *
     * @return list<string>
     */
    public function supplied(): array
    {
        return $this->kind === SetKind::Runtime ? [...array_keys($this->imports), '@webnubs/viewer'] : [];
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return $this->document;
    }

    /**
     * @param  array<mixed>  $json
     * @return array<string, string>
     */
    private static function stringMap(array $json, string $label, string $file, ?string $key = null, bool $allowEmpty = true): array
    {
        $value = $json[$key ?? $label] ?? null;
        if (! is_array($value) || (! $allowEmpty && $value === [])) {
            throw new PrebuiltSetRefused("{$file} has no \"{$label}\" object.");
        }
        foreach ($value as $k => $v) {
            if (! is_string($k) || ! is_string($v)) {
                throw new PrebuiltSetRefused("{$file}'s \"{$label}\" maps something that is not a string.");
            }
        }

        return $value;
    }
}
