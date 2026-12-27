<?php

namespace Tests\Validation;

use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\FormSchema\FormSchemaCheck;

final class FormSchemaCheckTest extends TestCase
{
    private const GOOD = '{"configVersion":3,"type":"object","properties":{"title":{"type":"string","x-grout":{"field":"string","label":"w.title"}}}}';

    public function test_bytes_that_are_not_utf8_are_refused_as_form_005(): void
    {
        $verdict = (new FormSchemaCheck)->check("\xff");
        $this->assertFalse($verdict->ok);
        $this->assertSame('FORM-005', $verdict->problems[0]->rule);
        $this->assertSame('', $verdict->problems[0]->pointer);
    }

    public function test_text_that_is_not_json_is_refused_as_form_005(): void
    {
        $this->assertSame('FORM-005', (new FormSchemaCheck)->check('{')->problems[0]->rule);
    }

    public function test_a_document_that_is_not_an_object_is_refused_as_form_005(): void
    {
        $this->assertSame('FORM-005', (new FormSchemaCheck)->check('[]')->problems[0]->rule);
    }

    public function test_a_required_boolean_with_no_default_is_refused_as_form_060_at_the_property(): void
    {
        $verdict = (new FormSchemaCheck)->check('{"configVersion":1,"type":"object","required":["shuffleOptions"],"properties":{"shuffleOptions":{"type":"boolean","x-grout":{"field":"boolean","label":"w.shuffle"}}}}');
        $this->assertFalse($verdict->ok);
        $problem = $verdict->problems[0];
        $this->assertSame('FORM-060', $problem->rule);
        $this->assertSame('/properties/shuffleOptions', $problem->pointer);
        $this->assertStringContainsString('shuffleOptions', $problem->message);
        $this->assertStringContainsString('"default"', $problem->message);
        $this->assertStringContainsString('"enum"', $problem->message);
    }

    public function test_a_default_of_false_is_a_default(): void
    {
        $verdict = (new FormSchemaCheck)->check('{"configVersion":1,"type":"object","required":["a"],"properties":{"a":{"type":"boolean","default":false,"x-grout":{"field":"boolean","label":"w.a"}}}}');
        $this->assertTrue($verdict->ok, json_encode($verdict->problems));
    }

    public function test_an_accepted_document_reports_its_config_version(): void
    {
        $verdict = (new FormSchemaCheck)->check(self::GOOD);
        $this->assertTrue($verdict->ok, json_encode($verdict->problems));
        $this->assertSame(3, $verdict->configVersion);
    }

    public function test_a_config_version_written_as_a_whole_float_is_an_integer(): void
    {
        $verdict = (new FormSchemaCheck)->check(str_replace('"configVersion":3', '"configVersion":3.0', self::GOOD));
        $this->assertTrue($verdict->ok);
        $this->assertSame(3, $verdict->configVersion);
    }

    public function test_a_config_version_past_the_safe_range_is_refused_not_thrown(): void
    {
        $verdict = (new FormSchemaCheck)->check(str_replace('"configVersion":3', '"configVersion":9223372036854775808', self::GOOD));
        $this->assertFalse($verdict->ok);
    }

    public function test_each_stage_labels_its_rule(): void
    {
        $rule = fn (string $json) => array_values(array_unique(array_map(fn ($p) => $p->rule, (new FormSchemaCheck)->check($json)->problems)));

        $this->assertContains('FORM-041', $rule(str_replace('"type":"string",', '"type":"string","pattern":"^a",', self::GOOD)));
        $this->assertContains('FORM-045', $rule(str_replace('"type":"string",', '"type":"string","mininum":1,', self::GOOD)));
        $this->assertContains('FORM-048', $rule(str_replace('"type":"string",', '"type":"string","$anchor":"a",', self::GOOD)));
        $this->assertContains('FORM-051', $rule(str_replace('"type":"string",', '"type":"string","then":{},', self::GOOD)));
        $this->assertContains('FORM-020', $rule(str_replace('"type":"string",', '"type":"string","format":"hostname",', self::GOOD)));
        $this->assertContains('FORM-004', $rule(str_replace('"configVersion":3,', '', self::GOOD)));
        $this->assertContains('FORM-006', $rule(str_replace('"label":"w.title"', '"label":""', self::GOOD)));
        $this->assertContains('FORM-005', $rule(str_replace('"type":"string",', '"type":"strang",', self::GOOD)));
    }

    private static function withAccept(string $field, string $accept): string
    {
        $shape = $field === 'asset-ref'
            ? '"type":"object","required":["src"],"properties":{"src":{"type":"string","x-grout":{"field":"url","label":"w.src"}}},'
            : '"type":"string",';

        return '{"configVersion":1,"type":"object","properties":{"image":{'.$shape.'"x-grout":{"field":"'.$field.'","label":"w.image","accept":'.$accept.'}}}}';
    }

    public function test_a_bad_accept_list_is_refused_under_form_053_and_says_what_it_wants(): void
    {
        foreach (['[]', '["Image/PNG"]', '["image/*","image/*"]', '"image/*"'] as $accept) {
            $problems = (new FormSchemaCheck)->check(self::withAccept('asset-ref', $accept))->problems;
            $this->assertNotEmpty($problems, $accept);
            foreach ($problems as $problem) {
                $this->assertSame('FORM-053', $problem->rule, $accept);
                $this->assertStringContainsString('x-grout.accept', $problem->message);
                $this->assertStringContainsString('media type', $problem->message);
            }
        }
    }

    public function test_accept_on_a_field_that_is_not_an_asset_ref_says_so(): void
    {
        $problems = (new FormSchemaCheck)->check(self::withAccept('string', '["image/*"]'))->problems;

        $this->assertCount(1, $problems);
        $this->assertSame('FORM-053', $problems[0]->rule);
        $this->assertSame('/properties/image/x-grout', $problems[0]->pointer);
        $this->assertStringContainsString('only allowed on an asset-ref or slot field', $problems[0]->message);
    }

    public function test_a_good_accept_is_accepted_and_other_x_grout_faults_keep_form_006(): void
    {
        $this->assertTrue((new FormSchemaCheck)->check(self::withAccept('asset-ref', '["image/*","application/pdf"]'))->ok);
        $rules = array_map(fn ($p) => $p->rule, (new FormSchemaCheck)->check(str_replace('"label":"w.image"', '"label":""', self::withAccept('asset-ref', '["image/*"]')))->problems);
        $this->assertSame(['FORM-006'], array_values(array_unique($rules)));
    }
}
