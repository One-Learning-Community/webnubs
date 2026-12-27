<?php

namespace Tests\Validation;

use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\NeedsAttention;

/** Ported test for test from @webnubs/studio-editor's test/needs-attention.test.js. */
final class NeedsAttentionTest extends TestCase
{
    private static function json(string $json): mixed
    {
        return json_decode($json, false, 512, JSON_THROW_ON_ERROR);
    }

    private static function complete(): object
    {
        return self::json((string) file_get_contents(__DIR__.'/../fixtures/complete-schema.json'));
    }

    private static function scalar(): object
    {
        return self::json('{"type":"object","required":["flag","count","note","withDefault"],"properties":{
            "flag":{"type":"boolean","x-grout":{"field":"boolean","label":"flag.label","order":10}},
            "count":{"type":"number","x-grout":{"field":"number","label":"count.label","order":20}},
            "note":{"type":"string","x-grout":{"field":"string","label":"note.label","order":30}},
            "withDefault":{"type":"string","default":"a default","x-grout":{"field":"string","label":"withDefault.label","order":40}},
            "optional":{"type":"string","x-grout":{"field":"string","label":"optional.label","order":50}}}}');
    }

    private static function recursive(): object
    {
        $schema = self::json('{"type":"object","required":["tree"],"properties":{"tree":{"type":"object","required":["child"],"x-grout":{"field":"group","label":"tree.label"},"properties":{}}}}');
        $schema->properties->tree->properties->child = $schema->properties->tree;

        return $schema;
    }

    /** @return list<string> */
    private static function pointers(array $entries): array
    {
        return array_map(fn ($e) => $e->pointer, $entries);
    }

    private static function filled(string $extra = ''): object
    {
        return self::json('{"title":"T","summary":"S","published":true,"difficulty":"gentle","homepage":"https://example.com","cover":{"src":"https://example.com/c.png","alt":"A cover"}'.$extra.'}');
    }

    public function test_it_reports_every_required_defaultless_top_level_field_of_an_empty_config(): void
    {
        $this->assertSame(['/title', '/summary', '/published', '/difficulty', '/homepage', '/cover', '/cards'],
            self::pointers((new NeedsAttention)->derive(new \stdClass, self::complete())));
    }

    public function test_it_reports_them_in_form_order(): void
    {
        $found = (new NeedsAttention)->derive(new \stdClass, self::complete());
        $this->assertSame('deck.title.label', $found[0]->labelKey);
        $this->assertSame('deck.cards.label', end($found)->labelKey);
    }

    public function test_an_entry_carries_the_label_key_unresolved(): void
    {
        $first = (new NeedsAttention)->derive(new \stdClass, self::complete())[0];
        $this->assertSame(['/title', 'deck.title.label', 'string', null, null],
            [$first->pointer, $first->labelKey, $first->field, $first->itemPointer, $first->itemIndex]);
    }

    public function test_false_zero_and_empty_string_are_values(): void
    {
        $d = new NeedsAttention;
        $this->assertNotContains('/flag', self::pointers($d->derive(self::json('{"flag":false,"count":1,"note":"x"}'), self::scalar())));
        $this->assertNotContains('/count', self::pointers($d->derive(self::json('{"flag":true,"count":0,"note":"x"}'), self::scalar())));
        $this->assertNotContains('/note', self::pointers($d->derive(self::json('{"flag":true,"count":1,"note":""}'), self::scalar())));
        $this->assertSame(['/flag', '/count', '/note'], self::pointers($d->derive(new \stdClass, self::scalar())));
    }

    public function test_a_field_named_like_an_inherited_member_is_reported(): void
    {
        $schema = self::json('{"type":"object","required":["toString","constructor","valueOf"],"properties":{
            "toString":{"type":"string","x-grout":{"field":"string","label":"a","order":10}},
            "constructor":{"type":"string","x-grout":{"field":"string","label":"b","order":20}},
            "valueOf":{"type":"string","x-grout":{"field":"string","label":"c","order":30}}}}');
        $this->assertSame(['/toString', '/constructor', '/valueOf'], self::pointers((new NeedsAttention)->derive(new \stdClass, $schema)));
    }

    public function test_a_default_or_an_optional_field_needs_nothing(): void
    {
        $found = self::pointers((new NeedsAttention)->derive(new \stdClass, self::scalar()));
        $this->assertNotContains('/withDefault', $found);
        $this->assertNotContains('/optional', $found);
        $falsy = self::json('{"type":"object","required":["flag","count"],"properties":{
            "flag":{"type":"boolean","default":false,"x-grout":{"field":"boolean","label":"a","order":10}},
            "count":{"type":"number","default":0,"x-grout":{"field":"number","label":"b","order":20}}}}');
        $this->assertSame([], (new NeedsAttention)->derive(new \stdClass, $falsy));
    }

    public function test_a_hole_inside_a_group_is_reported_under_the_group(): void
    {
        $found = (new NeedsAttention)->derive(self::filled(',"cards":[],"attribution":{}'), self::complete());
        $this->assertSame(['/attribution/holder'], self::pointers($found));
        $this->assertSame('deck.attribution.holder.label', $found[0]->labelKey);
    }

    public function test_a_hole_inside_an_asset_is_reported_under_the_asset(): void
    {
        $config = self::json('{"title":"T","summary":"S","published":true,"difficulty":"gentle","homepage":"https://example.com","cover":{"src":"https://example.com/c.png"},"cards":[]}');
        $found = (new NeedsAttention)->derive($config, self::complete());

        $this->assertSame(['/cover/alt'], self::pointers($found));
    }

    public function test_a_hole_inside_the_second_item_of_a_repeat(): void
    {
        $found = (new NeedsAttention)->derive(self::filled(',"cards":[{"term":"one","definition":"first"},{"term":"two"},{"term":"three","definition":"third"}]'), self::complete());
        $this->assertSame(['/cards/1/definition'], self::pointers($found));
        $this->assertSame(['/cards/1', 1, 'card.definition.label'], [$found[0]->itemPointer, $found[0]->itemIndex, $found[0]->labelKey]);
    }

    public function test_an_item_reached_through_a_reference_is_walked(): void
    {
        $this->assertSame(['/cards/0/term', '/cards/0/definition'],
            self::pointers((new NeedsAttention)->derive(self::filled(',"cards":[{}]'), self::complete())));
    }

    public function test_a_repeat_with_no_items_reports_nothing(): void
    {
        $this->assertSame([], (new NeedsAttention)->derive(self::filled(',"cards":[]'), self::complete()));
    }

    public function test_an_absent_group_is_reported_and_not_entered(): void
    {
        $schema = self::json('{"type":"object","required":["profile"],"properties":{"profile":{"type":"object","required":["name"],
            "x-grout":{"field":"group","label":"profile.label","order":10},"properties":{"name":{"type":"string","x-grout":{"field":"string","label":"name.label"}}}}}}');
        $this->assertSame(['/profile'], self::pointers((new NeedsAttention)->derive(new \stdClass, $schema)));
    }

    public function test_a_config_that_is_not_an_object_reports_every_required_field(): void
    {
        foreach ([null, 'a string', 7, []] as $config) {
            $this->assertSame(['/flag', '/count', '/note'], self::pointers((new NeedsAttention)->derive($config, self::scalar())));
        }
    }

    public function test_a_schema_that_is_not_one_gives_an_empty_list(): void
    {
        foreach ([null, 'a string', 7, ['an', 'array']] as $schema) {
            $this->assertSame([], (new NeedsAttention)->derive(new \stdClass, $schema));
        }
    }

    public function test_a_recursive_schema_is_walked_to_the_configs_depth(): void
    {
        $this->assertSame(['/tree/child/child/child'],
            self::pointers((new NeedsAttention)->derive(self::json('{"tree":{"child":{"child":{}}}}'), self::recursive())));
    }

    public function test_a_config_that_contains_itself_terminates(): void
    {
        $config = self::json('{"tree":{}}');
        $config->tree->child = $config->tree;
        $this->assertSame([], (new NeedsAttention)->derive($config, self::recursive()));
    }

    public function test_a_ref_through_an_array_position_is_followed(): void
    {
        $withDefault = self::json('{"type":"object","required":["a"],"$defs":{"list":{"prefixItems":[{"type":"string","default":"x"}]}},"properties":{"a":{"$ref":"#/$defs/list/prefixItems/0"}}}');
        $this->assertSame([], (new NeedsAttention)->derive(new \stdClass, $withDefault));

        $group = self::json('{"type":"object","allOf":[{"type":"object","required":["z"],"x-grout":{"field":"group","label":"g"},"properties":{"z":{"type":"string"}}}],"properties":{"g":{"$ref":"#/allOf/0"}}}');
        $this->assertSame(['/g/z'], self::pointers((new NeedsAttention)->derive(self::json('{"g":{}}'), $group)));
    }

    public function test_a_self_referencing_ref_terminates(): void
    {
        $schema = self::json('{"$defs":{"a":{"$ref":"#/$defs/b"},"b":{"$ref":"#/$defs/a"}},"type":"object","required":["p"],"properties":{"p":{"$ref":"#/$defs/a"}}}');
        $found = (new NeedsAttention)->derive(new \stdClass, $schema);
        $this->assertSame(['/p'], self::pointers($found));
        $this->assertNull($found[0]->labelKey);
    }
}
