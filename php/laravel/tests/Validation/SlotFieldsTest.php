<?php

namespace Tests\Validation;

use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\SlotFields;

/** FORM-058: slot-field patterns, and the slot ids a config holds at them. */
final class SlotFieldsTest extends TestCase
{
    private static function slot(array $extra = []): array
    {
        return ['type' => 'string', 'x-grout' => ['label' => 'w.s', 'field' => 'slot'] + $extra];
    }

    private static function repeatOf(array $properties, array $extra = []): array
    {
        return ['type' => 'array', 'x-grout' => ['label' => 'w.r', 'field' => 'repeat'] + $extra, 'items' => ['type' => 'object', 'properties' => $properties]];
    }

    public function test_a_stepper_has_one_slot_field_per_step(): void
    {
        $schema = ['configVersion' => 2, 'type' => 'object', 'properties' => ['steps' => self::repeatOf(['slot' => self::slot()])]];
        $this->assertSame([['pattern' => '/steps/*/slot', 'containers' => true]], SlotFields::of($schema));
        $this->assertSame([['pattern' => '/steps/*/slot', 'containers' => true]], SlotFields::of(json_decode(json_encode($schema))));
    }

    public function test_an_order_written_as_a_whole_number_float_counts_as_that_integer_however_the_schema_was_decoded(): void
    {
        // The installer decodes in array mode, where `10.0` stays a float; JavaScript reads it as 10.
        $text = '{"type":"object","properties":{"later":{"type":"string","x-grout":{"label":"w.l","field":"slot","order":20}},'
            .'"sooner":{"type":"string","x-grout":{"label":"w.s","field":"slot","order":10.0}}}}';
        $expected = [['pattern' => '/sooner', 'containers' => true], ['pattern' => '/later', 'containers' => true]];
        $this->assertSame($expected, SlotFields::of(json_decode($text, true)));
        $this->assertSame($expected, SlotFields::of(json_decode($text)));
    }

    public function test_form_order_accept_and_containers(): void
    {
        $intro = self::slot();
        $intro['x-grout']['order'] = 1;
        $schema = ['type' => 'object', 'properties' => [
            'sections' => self::repeatOf(['parts' => self::repeatOf(['slot' => self::slot()]), 'intro' => $intro]),
            'feature' => self::slot(['accept' => ['@webnubs/widget-mcq'], 'containers' => false]),
        ]];
        $fields = SlotFields::of($schema);
        $this->assertSame([
            ['pattern' => '/sections/*/intro', 'containers' => true],
            ['pattern' => '/sections/*/parts/*/slot', 'containers' => true],
            ['pattern' => '/feature', 'accept' => ['@webnubs/widget-mcq'], 'containers' => false],
        ], $fields);

        $config = ['feature' => 's-f', 'sections' => [
            ['parts' => [['slot' => 's-1a'], ['slot' => 's-1b']], 'intro' => 's-1i'],
            ['parts' => [['slot' => 's-2a']], 'intro' => 's-2i'],
        ]];
        $this->assertSame(['s-1i', 's-1a', 's-1b', 's-2i', 's-2a', 's-f'], array_column(SlotFields::idsIn($config, $fields), 'slotId'));
    }

    public function test_ids_skip_empty_and_wrong_values_and_carry_pointers(): void
    {
        $fields = [['pattern' => '/steps/*/slot', 'containers' => true]];
        $this->assertSame([['slotId' => 's-a', 'pointer' => '/steps/3/slot']],
            SlotFields::idsIn(['steps' => [['slot' => ''], [], ['slot' => 7], ['slot' => 's-a']]], $fields));
        $this->assertSame([], SlotFields::idsIn(['steps' => 'no'], $fields));
        $this->assertSame([], SlotFields::idsIn(null, $fields));
    }

    public function test_no_slot_field(): void
    {
        $this->assertSame([], SlotFields::of(['type' => 'object', 'properties' => []]));
        $this->assertSame([], SlotFields::of(null));
    }
}
