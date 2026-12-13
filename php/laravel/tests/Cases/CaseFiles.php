<?php

namespace Tests\Cases;

use RuntimeException;

/** Reads `spec/cases/` from this repository, decoded in object mode. */
final class CaseFiles
{
    public static function root(): string
    {
        $root = realpath(__DIR__.'/../../../../spec/cases');
        if ($root === false) {
            throw new RuntimeException('spec/cases is not where this package expects it (../../spec/cases).');
        }

        return $root;
    }

    /** @return list<string> the case folders, sorted */
    public static function kinds(): array
    {
        $kinds = array_map('basename', glob(self::root().'/*', GLOB_ONLYDIR) ?: []);
        sort($kinds);

        return $kinds;
    }

    /** @return array<string, list<object>> file name => its groups */
    public static function read(string $kind): array
    {
        $files = glob(self::root()."/{$kind}/*.json") ?: [];
        sort($files);
        $out = [];
        foreach ($files as $file) {
            $out[basename($file)] = json_decode((string) file_get_contents($file), false, 512, JSON_THROW_ON_ERROR);
        }

        return $out;
    }

    /**
     * One data-provider row per test: name => [group, test].
     *
     * @param  list<string>  $except  file names to leave out
     * @return array<string, array{object, object}>
     */
    public static function rows(string $kind, array $except = []): array
    {
        $rows = [];
        foreach (self::read($kind) as $file => $groups) {
            if (in_array($file, $except, true)) {
                continue;
            }
            foreach ($groups as $g => $group) {
                foreach ($group->tests ?? [$group] as $t => $test) {
                    $rows["{$kind}/{$file} #{$g}.{$t} {$test->description}"] = [$group, $test];
                }
            }
        }

        return $rows;
    }
}
