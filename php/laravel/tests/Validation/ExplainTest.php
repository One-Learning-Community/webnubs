<?php

namespace Tests\Validation;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\Settings\Explain;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;
use WebNubs\Laravel\Validation\Settings\SettingsProblem;

/**
 * The sentences an author reads from the save check. The expected ones are in the editor's own test
 * file (`packages/content-validate/test/fixtures/explanations.json`), so the two cannot say different things.
 */
final class ExplainTest extends TestCase
{
    private const REPO = __DIR__.'/../../../..';

    private static function json(string $path): mixed
    {
        return json_decode((string) file_get_contents(self::REPO.'/'.$path), false, 512, JSON_THROW_ON_ERROR);
    }

    /** @return array<string, array{object}> */
    public static function rows(): array
    {
        $rows = [];
        foreach (self::json('packages/content-validate/test/fixtures/explanations.json') as $row) {
            $rows[$row->description] = [$row];
        }

        return $rows;
    }

    #[DataProvider('rows')]
    public function test_it_says_what_the_editor_says(object $row): void
    {
        $widget = $row->widget ?? null;
        $schema = $widget === null ? $row->schema : self::json("widgets/{$widget}/form-schema.json");
        $catalog = (array) ($widget === null ? ($row->catalog ?? []) : self::json("widgets/{$widget}/authoring/en.json"));

        $said = Explain::explain($row->value, $schema, $row->metadata ?? null, fn (string $key) => $catalog[$key] ?? $key);

        $this->assertSame(
            array_map(fn (object $p) => [$p->pointer, $p->message], $row->problems),
            array_map(fn (SettingsProblem $p) => [$p->pointer, $p->message], $said),
        );
    }

    /** Silent on what is valid, never silent on what is not, over every settings case of the specification. */
    public function test_it_speaks_exactly_when_the_check_refuses(): void
    {
        $seen = 0;
        foreach (glob(self::REPO.'/spec/cases/settings/*.json') ?: [] as $file) {
            foreach (json_decode((string) file_get_contents($file), false, 512, JSON_THROW_ON_ERROR) as $group) {
                foreach ($group->tests as $test) {
                    $seen++;
                    if (! is_object($group->schema)) {
                        continue;
                    }
                    $valid = (new SettingsCheck)->check($test->value, $group->schema, $group->metadata ?? null)->valid;
                    $said = Explain::explain($test->value, $group->schema, $group->metadata ?? null);
                    $this->assertSame(! $valid, $said !== [], "{$group->description}: {$test->description}");
                }
            }
        }
        $this->assertGreaterThan(50, $seen);
    }
}
