<?php

namespace Tests\Integrity;

use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;

class IntegrityTest extends TestCase
{
    #[Test]
    public function it_round_trips_and_normalises_the_digest_to_lowercase(): void
    {
        $hex = hash('sha384', 'x');
        $integrity = Integrity::parse('sha384-'.strtoupper($hex));

        $this->assertSame(HashAlgorithm::Sha384, $integrity->algorithm);
        $this->assertSame('sha384-'.$hex, (string) $integrity);
    }

    #[Test]
    public function it_refuses_an_algorithm_this_host_does_not_implement(): void
    {
        // INTEGRITY-003
        $this->expectException(UnsupportedHashAlgorithm::class);

        Integrity::parse('md5-d41d8cd98f00b204e9800998ecf8427e');
    }

    #[Test]
    public function it_refuses_a_value_without_an_algorithm(): void
    {
        $this->expectException(MalformedIntegrity::class);

        Integrity::parse('d41d8cd98f00b204e9800998ecf8427e');
    }

    #[Test]
    public function it_refuses_a_non_hex_digest(): void
    {
        $this->expectException(MalformedIntegrity::class);

        Integrity::parse('sha256-'.str_repeat('z', 64));
    }

    #[Test]
    public function it_matches_a_file_by_its_own_algorithm(): void
    {
        $file = tempnam(sys_get_temp_dir(), 'grout');
        file_put_contents($file, 'export default 1;');

        try {
            $this->assertTrue(Integrity::parse('sha512-'.hash('sha512', 'export default 1;'))->matchesFile($file));
            $this->assertFalse(Integrity::parse('sha512-'.hash('sha512', 'something else'))->matchesFile($file));
        } finally {
            unlink($file);
        }
    }

    #[Test]
    public function a_base64_sha512_from_npm_verifies(): void
    {
        $integrity = Integrity::parse('sha512-'.base64_encode(hash('sha512', 'x', true)));

        $this->assertTrue($integrity->matchesBytes('x'));
        $this->assertFalse($integrity->matchesBytes('y'));
    }

    #[Test]
    public function hex_and_base64_spellings_give_the_same_digest(): void
    {
        $hex = Integrity::parse('sha256-'.hash('sha256', 'x'));
        $b64 = Integrity::parse('sha256-'.base64_encode(hash('sha256', 'x', true)));

        $this->assertSame($hex->digest, $b64->digest);
    }

    #[Test]
    public function a_non_canonical_base64_tail_decodes_to_the_same_digest(): void
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
        $canonical = base64_encode(hash('sha256', 'x', true));
        $last = $canonical[strlen($canonical) - 2]; // the character before '='
        $twisted = substr($canonical, 0, -2).$alphabet[strpos($alphabet, $last) ^ 1].'=';
        $this->assertNotSame($canonical, $twisted);

        $this->assertSame(
            Integrity::parse('sha256-'.$canonical)->digest,
            Integrity::parse('sha256-'.$twisted)->digest,
        );
    }

    #[Test]
    public function a_base64_digest_of_the_wrong_length_is_malformed(): void
    {
        $this->expectException(MalformedIntegrity::class);

        Integrity::parse('sha256-'.rtrim(base64_encode(hash('sha256', 'x', true)), '=')); // 43 characters
    }

    #[Test]
    public function a_base64_digest_of_the_right_length_but_bad_alphabet_is_malformed(): void
    {
        $this->expectException(MalformedIntegrity::class);

        Integrity::parse('sha256-'.str_repeat('!', 43).'=');
    }

    #[Test]
    public function to_sri_round_trips(): void
    {
        foreach (HashAlgorithm::cases() as $alg) {
            $integrity = Integrity::ofBytes('x', $alg);

            $this->assertSame($alg->value.'-'.base64_encode(hash($alg->value, 'x', true)), $integrity->toSri());
            $this->assertEquals($integrity, Integrity::parse($integrity->toSri()));
        }
    }
}
