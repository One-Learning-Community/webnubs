<?php

namespace Tests\Feature\Grout;

use App\Grout\Viewer\Isolation;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/** grout.isolation: a deployment decision with two values and nothing in between. */
class IsolationConfigTest extends TestCase
{
    #[Test]
    public function inline_is_the_default(): void
    {
        $this->assertSame(Isolation::Inline, Isolation::current(), 'the test environment sets no GROUT_ISOLATION');
        config(['grout.isolation' => null]);
        $this->assertSame(Isolation::Inline, Isolation::current());
    }

    #[Test]
    public function frame_is_frame(): void
    {
        config(['grout.isolation' => 'frame']);
        $this->assertSame(Isolation::Frame, Isolation::current());
    }

    #[Test]
    public function any_other_value_throws_naming_it(): void
    {
        config(['grout.isolation' => 'bogus']);
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('bogus');
        Isolation::current();
    }
}
