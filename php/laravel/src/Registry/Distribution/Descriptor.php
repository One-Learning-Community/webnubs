<?php

namespace WebNubs\Laravel\Registry\Distribution;

use JsonException;
use stdClass;
use Throwable;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\FileRole;

/**
 * A widget distribution's `grout.json` (module-topology §8.7, MODULE-033 to MODULE-036), read
 * whole: every fault is collected, each at its deepest pointer, before anything is thrown.
 *
 * The fault code `malformed-json` is host-only: `fromJson` raises it for text that is not JSON.
 * It cannot occur in the shared cases, which are already-decoded values.
 */
final readonly class Descriptor
{
    private const SEGMENT = '/^[A-Za-z0-9][A-Za-z0-9._-]*$/D';

    private const LOCALE = '/^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/D';

    private const NAME = '/^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/D';

    private const SCHEME = '/^[A-Za-z][A-Za-z0-9+.-]*:/';

    private const DIGESTS = [
        'sha256' => ['/^[A-Za-z0-9+\/]{43}=$/D', '/^[0-9a-f]{64}$/D'],
        'sha384' => ['/^[A-Za-z0-9+\/]{64}$/D', '/^[0-9a-f]{96}$/D'],
        'sha512' => ['/^[A-Za-z0-9+\/]{86}==$/D', '/^[0-9a-f]{128}$/D'],
    ];

    /** The members that hold one file, and the extension its path must end in. */
    private const FILE_MEMBERS = [
        'module' => '.js',
        'elementManifest' => '.json',
        'formSchema' => '.json',
        'migrations' => '.js',
    ];

    private const REQUIRED = ['descriptorVersion', 'name', 'title', 'module', 'externals'];

    /** A valid custom element name, as far as a descriptor is held to it (MODULE-041). */
    private const ELEMENT_NAME = '/^[a-z][a-z0-9._]*-[a-z0-9._-]*$/D';

    /** The names the HTML specification reserves, which no custom element may take. */
    private const RESERVED_ELEMENT_NAMES = [
        'annotation-xml', 'color-profile', 'font-face', 'font-face-src', 'font-face-uri',
        'font-face-format', 'font-face-name', 'missing-glyph',
    ];

    /**
     * @param  array<string, string>  $catalogs  locale => path
     * @param  list<string>  $externals
     * @param  list<string>  $authoringElements  the tag names the authoring module supplies
     */
    public function __construct(
        public int $version,
        public string $name,
        public string $title,
        public string $module,
        public ?string $elementManifest,
        public ?string $formSchema,
        public array $catalogs,
        public ?string $migrations,
        public array $externals,
        public ?string $authoringModule = null,
        public array $authoringElements = [],
    ) {}

    /** @throws DescriptorRefused */
    public static function fromJson(string $json): self
    {
        try {
            $value = json_decode($json, false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new DescriptorRefused([new DescriptorFault('', 'malformed-json', 'MODULE-034', 'The descriptor is not valid JSON: '.$e->getMessage())]);
        }

        return self::fromObject($value);
    }

    /** @throws DescriptorRefused */
    public static function fromObject(mixed $value): self
    {
        $faults = [];
        $integrity = [];
        $descriptor = self::collect($faults, '', $value, false, $integrity);
        if ($descriptor === null || $faults !== []) {
            throw new DescriptorRefused($faults);
        }

        return $descriptor;
    }

    /**
     * The non-module files in order: element manifest, form schema, catalogs (in descriptor
     * order), migrations. `locale` is '' except for a catalog.
     *
     * @return list<array{role: FileRole, path: string, locale: string}>
     */
    public function files(): array
    {
        $out = [];
        if ($this->elementManifest !== null) {
            $out[] = ['role' => FileRole::ElementManifest, 'path' => $this->elementManifest, 'locale' => ''];
        }
        if ($this->formSchema !== null) {
            $out[] = ['role' => FileRole::FormSchema, 'path' => $this->formSchema, 'locale' => ''];
        }
        foreach ($this->catalogs as $locale => $path) {
            $out[] = ['role' => FileRole::Catalog, 'path' => $path, 'locale' => (string) $locale];
        }
        if ($this->migrations !== null) {
            $out[] = ['role' => FileRole::Migrations, 'path' => $this->migrations, 'locale' => ''];
        }
        if ($this->authoringModule !== null) {
            $out[] = ['role' => FileRole::AuthoringModule, 'path' => $this->authoringModule, 'locale' => ''];
        }

        return $out;
    }

    public static function escape(string $key): string
    {
        return str_replace(['~', '/'], ['~0', '~1'], $key);
    }

    /**
     * Check one descriptor (or one listed entry, when $listed) at $base, appending to $faults.
     * Returns the descriptor when this document added no fault, else null.
     *
     * @param  list<DescriptorFault>  $faults
     * @param  array<string, Integrity>  $integrity  filled with each listed file's integrity, by path
     *
     * @internal
     */
    public static function collect(array &$faults, string $base, mixed $doc, bool $listed, array &$integrity): ?self
    {
        $before = count($faults);
        $add = function (string $pointer, string $code, string $req, string $message) use (&$faults): void {
            $faults[] = new DescriptorFault($pointer, $code, $req, $message);
        };

        if (! $doc instanceof stdClass) {
            $add($base, 'wrong-type', $listed ? 'INTEGRITY-013' : 'MODULE-034', 'This must be an object.');

            return null;
        }
        $members = (array) $doc;
        $at = fn (string $key) => $base.'/'.self::escape($key);

        if (array_key_exists('descriptorVersion', $members)) {
            $v = $members['descriptorVersion'];
            // An integer-valued float is an integer here, as in JSON (1.0 is 1). Compare before
            // casting: a float past the int range has no int to become, and is just another
            // version this host does not read.
            $shown = null;
            if (is_float($v) && is_finite($v) && floor($v) === $v) {
                if ($v === 1.0) {
                    $v = 1;
                } elseif (abs($v) < 9.0e18) {
                    $v = (int) $v;
                } else {
                    $shown = sprintf('%.0f', $v);
                    $v = 0;
                }
            }
            if (! is_int($v)) {
                $add($at('descriptorVersion'), 'wrong-type', 'MODULE-034', '"descriptorVersion" must be an integer.');
            } elseif ($v !== 1) {
                $add($at('descriptorVersion'), 'unsupported-version', 'MODULE-034', 'Descriptor version '.($shown ?? $v).' is not one this host reads (1).');

                return null;
            }
        }
        foreach (self::REQUIRED as $key) {
            if (! array_key_exists($key, $members)) {
                $add($at($key), 'missing-member', 'MODULE-034', "\"{$key}\" is required.");
            }
        }
        $known = ['descriptorVersion', 'name', 'title', 'externals', 'catalogs', 'authoring', ...array_keys(self::FILE_MEMBERS)];
        foreach (array_keys($members) as $key) {
            if (! in_array((string) $key, $known, true)) {
                $add($at((string) $key), 'unknown-member', 'MODULE-034', "\"{$key}\" is not a descriptor member.");
            }
        }

        $paths = [];
        if (array_key_exists('name', $members)) {
            $name = $members['name'];
            if (! is_string($name)) {
                $add($at('name'), 'wrong-type', 'MODULE-034', '"name" must be a string.');
            } elseif (mb_strlen($name) > 214 || preg_match(self::NAME, $name) !== 1) {
                $add($at('name'), 'bad-name', 'MODULE-036', 'The name is not a valid package name.');
            }
        }
        if (array_key_exists('title', $members)) {
            $title = $members['title'];
            if (! is_string($title)) {
                $add($at('title'), 'wrong-type', 'MODULE-034', '"title" must be a string.');
            } elseif ($title === '' || mb_strlen($title) > 200 || preg_match('/\p{Cc}/u', $title) === 1) {
                $add($at('title'), 'bad-title', 'MODULE-036', 'The title must be 1 to 200 characters with no control characters.');
            }
        }
        foreach (self::FILE_MEMBERS as $key => $extension) {
            if (array_key_exists($key, $members)) {
                $paths[$key] = self::checkFile($faults, $at($key), $members[$key], $extension, $listed, $integrity);
            }
        }
        $catalogs = [];
        if (array_key_exists('catalogs', $members)) {
            $c = $members['catalogs'];
            if (! $c instanceof stdClass) {
                $add($at('catalogs'), 'wrong-type', 'MODULE-034', '"catalogs" must be an object.');
            } else {
                foreach ((array) $c as $tag => $value) {
                    $tag = (string) $tag;
                    $pointer = $at('catalogs').'/'.self::escape($tag);
                    if (preg_match(self::LOCALE, $tag) !== 1) {
                        $add($pointer, 'bad-locale', 'MODULE-035', "\"{$tag}\" is not a language tag.");
                    }
                    $path = self::checkFile($faults, $pointer, $value, '.json', $listed, $integrity);
                    if ($path !== null) {
                        $catalogs[$tag] = $path;
                    }
                }
            }
        }
        $authoringModule = null;
        $authoringElements = [];
        if (array_key_exists('authoring', $members)) {
            $a = $members['authoring'];
            $ap = $at('authoring');
            if (! $a instanceof stdClass) {
                $add($ap, 'wrong-type', 'MODULE-041', '"authoring" must be an object.');
            } else {
                $am = (array) $a;
                foreach (array_keys($am) as $key) {
                    if (! in_array((string) $key, ['module', 'elements'], true)) {
                        $add($ap.'/'.self::escape((string) $key), 'unknown-member', 'MODULE-041', "\"{$key}\" is not a member of \"authoring\".");
                    }
                }
                foreach (['module', 'elements'] as $key) {
                    if (! array_key_exists($key, $am)) {
                        $add("{$ap}/{$key}", 'missing-member', 'MODULE-041', "\"authoring.{$key}\" is required.");
                    }
                }
                if (array_key_exists('module', $am)) {
                    $authoringModule = self::checkFile($faults, "{$ap}/module", $am['module'], '.js', $listed, $integrity);
                    // One file cannot be two modules: a learner's page would then load the editor's
                    // code, or the editor would import upgrade steps as controls.
                    if ($authoringModule !== null && in_array($authoringModule, [$paths['module'] ?? null, $paths['migrations'] ?? null], true)) {
                        $add("{$ap}/module", 'bad-path', 'MODULE-041', 'The authoring module cannot be the widget module or the migrations entry.');
                    }
                }
                if (array_key_exists('elements', $am)) {
                    $els = $am['elements'];
                    if (! is_array($els)) {
                        $add("{$ap}/elements", 'wrong-type', 'MODULE-041', '"authoring.elements" must be an array.');
                    } elseif ($els === []) {
                        $add("{$ap}/elements", 'bad-element', 'MODULE-041', '"authoring.elements" must name at least one element.');
                    } else {
                        foreach ($els as $i => $entry) {
                            if (! is_string($entry)) {
                                $add("{$ap}/elements/{$i}", 'wrong-type', 'MODULE-041', 'An element must be a string.');
                            } elseif (preg_match(self::ELEMENT_NAME, $entry) !== 1
                                || in_array($entry, self::RESERVED_ELEMENT_NAMES, true)
                                || in_array($entry, $authoringElements, true)) {
                                $add("{$ap}/elements/{$i}", 'bad-element', 'MODULE-041', "\"{$entry}\" is not a custom element name, or is listed twice.");
                            }
                            if (is_string($entry)) {
                                $authoringElements[] = $entry;
                            }
                        }
                    }
                }
            }
        }
        $externals = [];
        if (array_key_exists('externals', $members)) {
            $e = $members['externals'];
            if (! is_array($e)) {
                $add($at('externals'), 'wrong-type', 'MODULE-034', '"externals" must be an array.');
            } else {
                foreach ($e as $i => $entry) {
                    $pointer = $at('externals')."/{$i}";
                    if (! is_string($entry)) {
                        $add($pointer, 'wrong-type', 'MODULE-034', 'An external must be a string.');
                    } elseif ($entry === '' || $entry[0] === '.' || $entry[0] === '/' || preg_match(self::SCHEME, $entry) === 1) {
                        $add($pointer, 'bad-specifier', 'MODULE-034', "\"{$entry}\" is not a bare specifier.");
                    } else {
                        $externals[] = $entry;
                    }
                }
            }
        }

        if (count($faults) !== $before) {
            return null;
        }

        return new self(
            1,
            $members['name'],
            $members['title'],
            $paths['module'],
            $paths['elementManifest'] ?? null,
            $paths['formSchema'] ?? null,
            $catalogs,
            $paths['migrations'] ?? null,
            $externals,
            $authoringModule,
            $authoringElements,
        );
    }

    /**
     * One file: a bare path in a descriptor, a `{path, integrity}` object in a listed entry.
     * Returns the path when it is sound.
     *
     * @param  list<DescriptorFault>  $faults
     * @param  array<string, Integrity>  $integrity
     */
    private static function checkFile(array &$faults, string $pointer, mixed $value, string $extension, bool $listed, array &$integrity): ?string
    {
        $add = function (string $p, string $code, string $req, string $message) use (&$faults): void {
            $faults[] = new DescriptorFault($p, $code, $req, $message);
        };

        if (! $listed) {
            if (! is_string($value)) {
                $add($pointer, 'wrong-type', 'MODULE-034', 'A file must be given as a path string.');
            } elseif (! self::isPath($value, $extension)) {
                $add($pointer, 'bad-path', 'MODULE-035', "\"{$value}\" is not a path inside the distribution ending in {$extension}.");
            } else {
                return $value;
            }

            return null;
        }

        if (! $value instanceof stdClass) {
            $add($pointer, 'wrong-type', 'INTEGRITY-013', 'A listed file must be an object with "path" and "integrity".');

            return null;
        }
        $members = (array) $value;
        foreach (array_keys($members) as $key) {
            if ((string) $key !== 'path' && (string) $key !== 'integrity') {
                $add($pointer.'/'.self::escape((string) $key), 'unknown-member', 'INTEGRITY-013', "\"{$key}\" is not a member of a listed file.");
            }
        }
        $path = null;
        if (! array_key_exists('path', $members)) {
            $add("{$pointer}/path", 'missing-member', 'INTEGRITY-013', 'A listed file needs a "path".');
        } else {
            $path = self::checkFile($faults, "{$pointer}/path", $members['path'], $extension, false, $integrity);
        }
        $parsed = null;
        if (! array_key_exists('integrity', $members)) {
            $add("{$pointer}/integrity", 'missing-member', 'INTEGRITY-013', 'A listed file needs an "integrity".');
        } elseif (! is_string($members['integrity'])) {
            $add("{$pointer}/integrity", 'wrong-type', 'INTEGRITY-014', '"integrity" must be a string.');
        } else {
            $parsed = self::integrity($members['integrity']);
            if ($parsed === null) {
                $add("{$pointer}/integrity", 'bad-integrity', 'INTEGRITY-014', 'The integrity value is not "<algorithm>-<digest>" with a sha256, sha384 or sha512 digest.');
            }
        }
        if ($path !== null && $parsed !== null) {
            if (isset($integrity[$path]) && (string) $integrity[$path] !== (string) $parsed) {
                $add("{$pointer}/integrity", 'bad-integrity', 'INTEGRITY-013', "\"{$path}\" is listed twice with different integrity values.");

                return null;
            }
            $integrity[$path] = $parsed;

            return $path;
        }

        return null;
    }

    private static function integrity(string $value): ?Integrity
    {
        $dash = strpos($value, '-');
        if ($dash === false || $dash === 0) {
            return null;
        }
        $algorithm = substr($value, 0, $dash);
        if (! array_key_exists($algorithm, self::DIGESTS)) {
            return null;
        }
        $digest = substr($value, $dash + 1);
        [$base64, $hex] = self::DIGESTS[$algorithm];
        if (preg_match($base64, $digest) !== 1 && preg_match($hex, $digest) !== 1) {
            return null;
        }
        try {
            return Integrity::parse($value);
        } catch (Throwable) {
            return null;
        }
    }

    private static function isPath(string $value, string $extension): bool
    {
        if (! str_ends_with($value, $extension)) {
            return false;
        }

        return array_all(explode('/', $value), fn (string $s) => preg_match(self::SEGMENT, $s) === 1);
    }
}
