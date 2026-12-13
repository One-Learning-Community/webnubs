<?php

namespace Tests\Delivery\Page;

use InvalidArgumentException;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Page\Isolation;

/** webnubs.delivery.isolation: a deployment decision with two values and nothing in between. */
final class IsolationTest extends PackageTestCase
{
    #[Test]
    public function inline_is_the_default(): void
    {
        $this->assertSame(Isolation::Inline, Isolation::current());
        config(['webnubs.delivery.isolation' => null]);
        $this->assertSame(Isolation::Inline, Isolation::current());
    }

    #[Test]
    public function frame_is_frame(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $this->assertSame(Isolation::Frame, Isolation::current());
    }

    #[Test]
    public function any_other_value_throws_naming_it(): void
    {
        config(['webnubs.delivery.isolation' => 'bogus']);
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('bogus');
        Isolation::current();
    }
}
