<?php

namespace Tests\Validation;

use PHPUnit\Framework\TestCase;
use stdClass;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;

final class SettingsCheckTest extends TestCase
{
    private static function schema(string $json): object
    {
        return json_decode($json, false, 512, JSON_THROW_ON_ERROR);
    }

    public function test_an_empty_php_array_is_not_an_object(): void
    {
        $this->assertFalse((new SettingsCheck)->check([], self::schema('{"type":"object"}'))->valid);
    }

    public function test_an_empty_stdclass_is_an_object(): void
    {
        $this->assertTrue((new SettingsCheck)->check(new stdClass, self::schema('{"type":"object"}'))->valid);
    }

    public function test_an_error_under_a_property_named_with_a_slash_is_escaped(): void
    {
        $verdict = (new SettingsCheck)->check(
            json_decode('{"a/b": 3}'),
            self::schema('{"type":"object","properties":{"a/b":{"type":"string"}}}'),
        );
        $this->assertSame(['/a~1b'], array_map(fn ($e) => $e->pointer, $verdict->errors));
    }

    public function test_a_self_referencing_schema_is_checked_to_the_values_depth_and_stops(): void
    {
        $schema = self::schema('{"$defs":{"a":{"type":"object","properties":{"site":{"type":"string","x-grout":{"field":"url","label":"w.s"}},"x":{"$ref":"#/$defs/a"}}}},"$ref":"#/$defs/a"}');
        $value = json_decode('{"site":"http://a.example/","x":{"site":"http://b.example/","x":{}}}');
        $pointers = array_map(fn ($e) => $e->pointer, (new SettingsCheck)->check($value, $schema)->errors);
        sort($pointers);
        $this->assertSame(['/site', '/x/site'], $pointers);
    }

    public function test_a_ref_loop_with_no_descent_stops(): void
    {
        $schema = self::schema('{"$defs":{"a":{"$ref":"#/$defs/b"},"b":{"$ref":"#/$defs/a"}},"properties":{"p":{"$ref":"#/$defs/a"}}}');
        $verdict = (new SettingsCheck)->check(json_decode('{"p":1}'), $schema);
        $this->assertFalse($verdict->valid);
        $this->assertSame('validator', $verdict->errors[0]->keyword);
    }

    public function test_an_http_address_is_told_to_use_https(): void
    {
        $schema = self::schema('{"type":"string","x-grout":{"field":"url","label":"w.s"}}');
        foreach (['http://localhost/a.png', 'http://example.com/a.png'] as $value) {
            $this->assertSame(
                'This address uses http. It has to use https, even while you are testing on your own machine.',
                (new SettingsCheck)->check($value, $schema)->errors[0]->message,
            );
        }
        $this->assertSame(
            'The scheme "ftp:" is not permitted. Links must use https.',
            (new SettingsCheck)->check('ftp://example.com/a.png', $schema)->errors[0]->message,
        );
    }

    public function test_an_asset_ref_with_no_metadata_gives_one_asset_ref_error(): void
    {
        $verdict = (new SettingsCheck)->check(
            (object) ['src' => 'https://a.example/i.png'],
            self::schema('{"type":"object","required":["src"],"properties":{"src":{"type":"string","x-grout":{"field":"url","label":"w.s"}}},"x-grout":{"field":"asset-ref","label":"w.i"}}'),
        );
        $this->assertCount(1, $verdict->errors);
        $this->assertSame('/src', $verdict->errors[0]->pointer);
        $this->assertSame('asset-ref', $verdict->errors[0]->check);
        $this->assertSame('asset-ref', $verdict->errors[0]->keyword);
    }

    public function test_the_check_never_changes_the_value_it_is_given(): void
    {
        $value = json_decode('{"a":{}}');
        (new SettingsCheck)->check($value, self::schema('{"type":"object","properties":{"a":{"type":"object","properties":{"b":{"type":"boolean","default":false}}},"c":{"type":"string","default":"x"}},"required":["c"]}'));
        $this->assertSame('{"a":{}}', json_encode($value));
    }

    public function test_a_default_does_not_satisfy_required(): void
    {
        $verdict = (new SettingsCheck)->check(new stdClass, self::schema('{"type":"object","required":["c"],"properties":{"c":{"type":"string","default":"x"}}}'));
        $this->assertFalse($verdict->valid);
    }

    public function test_the_librarys_own_extensions_are_off(): void
    {
        // opis's `$data` keyword would read the minimum from the value; JSON Schema has no such thing.
        $verdict = (new SettingsCheck)->check(json_decode('{"min":5,"n":1}'), self::schema('{"type":"object","properties":{"n":{"type":"number","minimum":{"$data":"1/min"}}}}'));
        $this->assertNotSame([], $verdict->errors);
        $this->assertSame('', $verdict->errors[0]->pointer);
    }

    public function test_a_schema_is_judged_as_2020_12_whatever_its_schema_keyword_says(): void
    {
        // Under draft-07 a keyword beside $ref is ignored; under 2020-12 it applies (FORM-052).
        $schema = self::schema('{"$schema":"http://json-schema.org/draft-07/schema#","$defs":{"s":{"type":"string"}},"$ref":"#/$defs/s","maxLength":1}');
        $this->assertFalse((new SettingsCheck)->check('xyz', $schema)->valid);
    }

    public function test_a_schema_the_library_cannot_load_is_an_error_not_an_exception(): void
    {
        $verdict = (new SettingsCheck)->check('x', self::schema('{"type":"string","minLength":"x"}'));
        $this->assertFalse($verdict->valid);
        $this->assertSame('', $verdict->errors[0]->pointer);
    }
}
