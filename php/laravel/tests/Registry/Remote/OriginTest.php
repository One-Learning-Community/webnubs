<?php

namespace Tests\Registry\Remote;

use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Registry\Remote\Origin;

final class OriginTest extends TestCase
{
    #[Test]
    public function two_origins_are_equal_when_registry_and_package_are_equal(): void
    {
        $this->assertTrue((new Origin('https://r.example', '@a/w'))->equals(new Origin('https://r.example', '@a/w')));
        $this->assertFalse((new Origin('https://r.example', '@a/w'))->equals(new Origin('https://other.example', '@a/w')));
        $this->assertFalse((new Origin('https://r.example', '@a/w'))->equals(new Origin('https://r.example', '@a/x')));
        $this->assertFalse((new Origin('https://r.example', '@a/w'))->equals(null));
    }
}
