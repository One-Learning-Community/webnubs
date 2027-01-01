<?php

namespace Tests\Validation;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\FormSchema\Vocabulary;
use WebNubs\Laravel\Validation\Settings\Formats;

/**
 * The package carries copies of the form-schema meta-schemas and of @webnubs/form-schema's
 * vocabulary, because it cannot read an npm package at run time. These tests fail when a copy
 * drifts from its original in this repository.
 */
final class SchemaCopiesTest extends TestCase
{
    private const REPO = __DIR__.'/../../../..';

    private const PACKAGE = __DIR__.'/../../resources/schemas';

    /** @return array<string, array{string, string}> */
    public static function copies(): array
    {
        $rows = [];
        foreach (['form-schema.meta.schema.json', 'x-grout.schema.json', 'x-grout-root.schema.json', 'x-grout-messages.schema.json'] as $name) {
            $rows[$name] = [self::PACKAGE."/{$name}", self::REPO."/packages/form-schema/schemas/{$name}"];
        }
        $rows['the host\'s sentences'] = [self::PACKAGE.'/../messages/en.json', self::REPO.'/packages/content-validate/src/sentences.en.json'];
        $ajv = self::REPO.'/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/refs/json-schema-2020-12';
        foreach (['schema.json', ...array_map(fn ($f) => 'meta/'.basename($f), glob(self::PACKAGE.'/json-schema-2020-12/meta/*.json') ?: [])] as $name) {
            $rows["2020-12 {$name}"] = [self::PACKAGE."/json-schema-2020-12/{$name}", "{$ajv}/{$name}"];
        }

        return $rows;
    }

    #[DataProvider('copies')]
    public function test_the_copy_is_byte_identical(string $copy, string $original): void
    {
        if (! is_file($original)) {
            $this->markTestSkipped("The original is not installed here ({$original}).");
        }
        $this->assertFileEquals($original, $copy);
    }

    /** The quoted strings of one `export const` block of vocabulary.js, comments left out. */
    private static function constant(string $name): string
    {
        $source = (string) file_get_contents(self::REPO.'/packages/form-schema/src/vocabulary.js');
        $start = strpos($source, "export const {$name} ");
        $end = strpos($source, "\nexport ", $start + 1) ?: strlen($source);
        $block = substr($source, $start, $end - $start);

        return implode("\n", array_filter(explode("\n", $block), fn ($l) => ! preg_match('~^\s*(//|\*|/\*\*)~', $l)));
    }

    /** @return list<string> */
    private static function strings(string $text): array
    {
        preg_match_all("~'([^']*)'~", $text, $m);

        return $m[1];
    }

    public function test_the_known_keywords_match(): void
    {
        $this->assertSame(self::strings(self::constant('KNOWN_KEYWORDS')), Vocabulary::KNOWN_KEYWORDS);
    }

    public function test_the_forbidden_keywords_match(): void
    {
        preg_match_all("~keyword: '([^']*)',\s*requirement: '([^']*)'~", self::constant('FORBIDDEN_KEYWORDS'), $m, PREG_SET_ORDER);
        $this->assertSame(array_map(fn ($x) => [$x[1], $x[2]], $m), array_map(fn ($k, $r) => [$k, $r], array_keys(Vocabulary::FORBIDDEN_KEYWORDS), Vocabulary::FORBIDDEN_KEYWORDS));
    }

    public function test_the_subschema_positions_match(): void
    {
        $block = self::constant('SUBSCHEMA_POSITIONS');
        foreach (['map', 'array', 'single'] as $kind) {
            preg_match("~{$kind}: Object\\.freeze\\(\\[(.*?)\\]\\)~s", $block, $m);
            $this->assertSame(self::strings($m[1]), Vocabulary::SUBSCHEMA_POSITIONS[$kind], $kind);
        }
    }

    public function test_the_message_rules_match(): void
    {
        $this->assertSame(self::strings(self::constant('MESSAGE_RULES')), Vocabulary::MESSAGE_RULES);
    }

    public function test_the_formats_match(): void
    {
        $this->assertSame(self::strings(self::constant('IMPLEMENTED_FORMATS')), Formats::NAMES);
    }
}
