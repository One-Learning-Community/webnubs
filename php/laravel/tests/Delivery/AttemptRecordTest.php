<?php

namespace Tests\Delivery;

use WebNubs\Laravel\Delivery\State\AttemptRecord;
use JsonException;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

/**
 * The one canonical encoder for the whole-attempt record (STATE-008/-012).
 *
 * The same function measures the write path, the operator page and the framing pin, so
 * these tests hold its arithmetic to the byte.
 */
class AttemptRecordTest extends TestCase
{
    #[Test]
    public function framing_is_braces_quoted_keys_colons_and_commas(): void
    {
        $this->assertSame(2, AttemptRecord::framingBytes([]));
        $this->assertSame(6, AttemptRecord::framingBytes(['a']));
        $this->assertSame(11, AttemptRecord::framingBytes(['a', 'b']));
    }

    #[Test]
    public function a_record_is_its_framing_plus_the_sum_of_its_values(): void
    {
        $corpus = [
            [],
            ['a' => '1'],
            ['a' => '{}', 'b' => '[]'],
            ['z' => '"x"', 'a' => 'null', 'm' => '{"0":"z"}'],
            ['quote"d' => '0.1', 'back\\slash' => 'true', 'sl/ash' => '"é中😀"'],
            ["line\u{2028}sep" => '"a\u{2028}b"', "ctl\u{0001}" => '[1,2,3]', '<tag>&amp;' => '{"k":"v"}'],
        ];

        foreach ($corpus as $record) {
            $sum = array_sum(array_map('strlen', array_values($record)));

            $this->assertSame(
                AttemptRecord::framingBytes(array_map('strval', array_keys($record))) + $sum,
                AttemptRecord::recordBytes($record),
                'record: '.json_encode($record),
            );
        }
    }

    #[Test]
    public function the_record_encodes_like_the_equivalent_object_under_the_same_flags(): void
    {
        $values = ['b' => ['x' => 1], 'a' => 'é/😀', 'c' => null];
        $canonical = array_map(fn ($v) => AttemptRecord::encodeValue($v), $values);

        $object = new \stdClass;
        $object->a = 'é/😀';
        $object->b = (object) ['x' => 1];
        $object->c = null;

        $this->assertSame(json_encode($object, AttemptRecord::FLAGS), AttemptRecord::encodeRecord($canonical));
    }

    #[Test]
    public function line_terminators_are_written_raw_and_bytes_are_utf8_bytes(): void
    {
        $this->assertSame(2 + 3, strlen(AttemptRecord::encodeValue("\u{2028}")));
        $this->assertSame(2 + 3, strlen(AttemptRecord::encodeValue("\u{2029}")));
        $this->assertSame(2 + 2, strlen(AttemptRecord::encodeValue('é')));
        $this->assertSame(2 + 4, strlen(AttemptRecord::encodeValue('😀')));
        $this->assertSame('"a/b"', AttemptRecord::encodeValue('a/b'));
    }

    #[Test]
    public function objects_keep_their_shape_through_decode_and_encode(): void
    {
        foreach (['{}', '[]', '{"0":"z"}', '{"a":{}}', '[{}]', 'null', '0.1'] as $json) {
            $this->assertSame($json, AttemptRecord::encodeValue(AttemptRecord::decodeValue($json)));
        }
    }

    #[Test]
    public function nesting_deeper_than_the_limit_is_rejected_on_decode(): void
    {
        $ok = str_repeat('[', AttemptRecord::MAX_DEPTH).str_repeat(']', AttemptRecord::MAX_DEPTH);
        AttemptRecord::decodeValue($ok);

        $this->expectException(JsonException::class);
        AttemptRecord::decodeValue('['.$ok.']');
    }

    #[Test]
    public function bad_json_is_rejected_on_decode(): void
    {
        $this->expectException(JsonException::class);
        AttemptRecord::decodeValue('{nope');
    }
}
