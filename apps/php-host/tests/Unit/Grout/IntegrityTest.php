<?php

namespace Tests\Unit\Grout;

use App\Grout\Integrity\HashAlgorithm;
use App\Grout\Integrity\Integrity;
use App\Grout\Integrity\MalformedIntegrity;
use App\Grout\Integrity\UnsupportedHashAlgorithm;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

class IntegrityTest extends TestCase
{
    #[Test]
    public function it_round_trips_and_normalises_the_digest_to_lowercase(): void
    {
        $integrity = Integrity::parse('sha384-ABCDEF01');

        $this->assertSame(HashAlgorithm::Sha384, $integrity->algorithm);
        $this->assertSame('sha384-abcdef01', (string) $integrity);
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

        Integrity::parse('sha256-not+hex/base64=');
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
}
