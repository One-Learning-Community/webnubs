<?php

namespace WebNubs\Laravel\Registry\Distribution;

use JsonException;
use stdClass;

/**
 * A listed install manifest, `{"modules": [ ... ]}` (INTEGRITY-013, INTEGRITY-014).
 *
 * The fault code `malformed-json` is host-only: `fromJson` raises it for text that is not JSON.
 * It cannot occur in the shared cases, which are already-decoded values.
 */
final readonly class ListedManifest
{
    /** @param list<ListedEntry> $entries */
    public function __construct(public array $entries) {}

    /** @throws DescriptorRefused */
    public static function fromJson(string $json): self
    {
        try {
            $value = json_decode($json, false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new DescriptorRefused([new DescriptorFault('', 'malformed-json', 'INTEGRITY-013', 'The manifest is not valid JSON: '.$e->getMessage())], 'manifest');
        }

        return self::fromObject($value);
    }

    /** @throws DescriptorRefused */
    public static function fromObject(mixed $doc): self
    {
        $faults = [];
        if (! $doc instanceof stdClass) {
            self::add($faults, '', 'wrong-type', 'INTEGRITY-013', 'The manifest must be an object.');
        } else {
            $members = (array) $doc;
            foreach (array_keys($members) as $key) {
                if ((string) $key !== 'modules') {
                    self::add($faults, '/'.Descriptor::escape((string) $key), 'unknown-member', 'INTEGRITY-013', "\"{$key}\" is not a member of a listed manifest.");
                }
            }
            $modules = $members['modules'] ?? null;
            if (! array_key_exists('modules', $members)) {
                self::add($faults, '/modules', 'missing-member', 'INTEGRITY-013', 'The manifest has no "modules".');
            } elseif (! is_array($modules)) {
                self::add($faults, '/modules', 'wrong-type', 'INTEGRITY-013', '"modules" must be an array.');
            } elseif ($modules === []) {
                self::add($faults, '/modules', 'missing-member', 'INTEGRITY-013', '"modules" lists no module.');
            } else {
                $entries = [];
                foreach ($modules as $i => $entry) {
                    $integrity = [];
                    $d = Descriptor::collect($faults, "/modules/{$i}", $entry, true, $integrity);
                    if ($d !== null) {
                        $entries[] = new ListedEntry($d, $integrity);
                    }
                }
                if ($faults === []) {
                    return new self($entries);
                }
            }
        }

        throw new DescriptorRefused($faults, 'manifest');
    }

    /** @param list<DescriptorFault> $faults */
    private static function add(array &$faults, string $pointer, string $code, string $req, string $message): void
    {
        $faults[] = new DescriptorFault($pointer, $code, $req, $message);
    }
}
