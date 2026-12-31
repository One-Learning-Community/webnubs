<?php

namespace Tests\Authoring;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Authoring\EntryShape;
use WebNubs\Laravel\Authoring\ThemeValues;

/** What one widget entry has to look like before anything about it is looked up. */
final class EntryShapeTest extends TestCase
{
    private const LEAF = ['widgetId' => 'q', 'module' => 'widgets/q.js', 'configVersion' => 1, 'config' => ['a' => 1]];

    private const CONTAINER = self::LEAF + [
        'slots' => [['slotId' => 'a', 'childWidgetId' => 'b', 'label' => 'A step']],
        'aggregationPolicy' => 'mean',
        'unattemptedChildPolicy' => 'count-as-zero',
    ];

    #[Test]
    public function a_leaf_and_a_container_pass(): void
    {
        foreach ([self::LEAF, self::CONTAINER, ['gates' => []] + self::CONTAINER, ['tokens' => ['--wn-accent' => '#a00']] + self::LEAF] as $entry) {
            $this->assertSame([], EntryShape::problems(self::decode($entry), 0));
        }
    }

    /** @return array<string, array{array<string, mixed>, string, string}> */
    public static function refused(): array
    {
        $slot = fn (array $change) => ['slots' => [[...self::CONTAINER['slots'][0], ...$change]]] + self::CONTAINER;
        $without = fn (array $entry, string $key) => array_diff_key($entry, [$key => 1]);

        return [
            'a position' => [['order' => 1] + self::LEAF, 'ENVELOPE-028', '/order'],
            'an unknown key' => [['colour' => 1] + self::LEAF, 'ENVELOPE-028', '/colour'],
            'a key that needs escaping' => [['a/b' => 1] + self::LEAF, 'ENVELOPE-028', '/a~1b'],
            'no id' => [$without(self::LEAF, 'widgetId'), 'ENVELOPE-007', '/widgetId'],
            'an empty id' => [['widgetId' => ''] + self::LEAF, 'ENVELOPE-007', '/widgetId'],
            'a numeric id' => [['widgetId' => 4] + self::LEAF, 'ENVELOPE-007', '/widgetId'],
            'no settings' => [$without(self::LEAF, 'config'), 'ENVELOPE-029', '/configVersion'],
            'no settings version' => [$without(self::LEAF, 'configVersion'), 'ENVELOPE-029', '/configVersion'],
            'settings version zero' => [['configVersion' => 0] + self::LEAF, 'ENVELOPE-029', '/configVersion'],
            'a text settings version' => [['configVersion' => '1'] + self::LEAF, 'ENVELOPE-029', '/configVersion'],
            'settings that are a list' => [['config' => []] + self::LEAF, 'document:config-not-an-object', '/config'],
            'theme names without dashes' => [['tokens' => ['accent' => '#a00']] + self::LEAF, 'ENVELOPE-036', '/tokens'],
            'a theme value that is a number' => [['tokens' => ['--wn-accent' => 8]] + self::LEAF, 'ENVELOPE-036', '/tokens'],
            'a theme that is a list' => [['tokens' => ['#a00']] + self::LEAF, 'ENVELOPE-036', '/tokens'],
            'an empty theme that arrived as a list' => [['tokens' => []] + self::LEAF, 'ENVELOPE-036', '/tokens'],
            'policies without slots' => [['aggregationPolicy' => 'mean'] + self::LEAF, 'document:container-keys-without-slots', '/aggregationPolicy'],
            'gates without slots' => [['gates' => []] + self::LEAF, 'document:container-keys-without-slots', '/gates'],
            'slots not a list' => [['slots' => ['a' => 1]] + self::CONTAINER, 'ENVELOPE-031', '/slots'],
            'a slot that is not an object' => [['slots' => [1]] + self::CONTAINER, 'ENVELOPE-031', '/slots/0'],
            'a slot with a position' => [$slot(['index' => 1]), 'ENVELOPE-028', '/slots/0/index'],
            'a slot with another key' => [$slot(['at' => 1]), 'ENVELOPE-028', '/slots/0/at'],
            'a slot with no id' => [$slot(['slotId' => '']), 'ENVELOPE-031', '/slots/0/slotId'],
            'a slot with no child' => [$slot(['childWidgetId' => '']), 'ENVELOPE-031', '/slots/0/childWidgetId'],
            'no label' => [$slot(['label' => null]), 'ENVELOPE-032', '/slots/0/label'],
            'a blank label' => [$slot(['label' => '   ']), 'ENVELOPE-032', '/slots/0/label'],
            'a numeric label' => [$slot(['label' => 3]), 'ENVELOPE-032', '/slots/0/label'],
            'a control character in a label' => [$slot(['label' => "Pick\u{0007}"]), 'ENVELOPE-032', '/slots/0/label'],
            'a line separator in a label' => [$slot(['label' => "Pick\u{2028}"]), 'ENVELOPE-032', '/slots/0/label'],
            'weighted scoring' => [['aggregationPolicy' => 'weighted'] + self::CONTAINER, 'CONTAINER-008', '/aggregationPolicy'],
            'unknown scoring' => [['aggregationPolicy' => 'median'] + self::CONTAINER, 'ENVELOPE-033', '/aggregationPolicy'],
            'no scoring' => [$without(self::CONTAINER, 'aggregationPolicy'), 'ENVELOPE-033', '/aggregationPolicy'],
            'unknown skipped choice' => [['unattemptedChildPolicy' => 'skip'] + self::CONTAINER, 'ENVELOPE-034', '/unattemptedChildPolicy'],
            'gates not a list' => [['gates' => ['a' => 1]] + self::CONTAINER, 'ENVELOPE-035', '/gates'],
        ];
    }

    /** @param array<string, mixed> $entry */
    #[Test]
    #[DataProvider('refused')]
    public function each_rule_names_its_place_in_words(array $entry, string $rule, string $pointer): void
    {
        $problems = EntryShape::problems(self::decode($entry), 3);

        $this->assertCount(1, $problems, json_encode($problems));
        $this->assertSame($rule, $problems[0]->rule);
        $this->assertSame("/widgets/3{$pointer}", $problems[0]->pointer);
        $this->assertDoesNotMatchRegularExpression('/[A-Z]+-\d{3}|Nothing was/', $problems[0]->message);
        $this->assertStringEndsWith('.', $problems[0]->message);
    }

    #[Test]
    public function a_theme_value_is_at_most_128_characters(): void
    {
        $this->assertTrue(ThemeValues::valid(['--a' => str_repeat('é', 128)]));
        $this->assertFalse(ThemeValues::valid(['--a' => str_repeat('é', 129)]));
        $this->assertTrue(ThemeValues::valid([]));
    }

    /** @param array<string, mixed> $entry */
    private static function decode(array $entry): object
    {
        return json_decode(json_encode((object) $entry, JSON_THROW_ON_ERROR), false, flags: JSON_THROW_ON_ERROR);
    }
}
