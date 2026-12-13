<?php

namespace Tests\Support;

use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Support\Pointer;

final class PointerTest extends TestCase
{
    public function test_a_slash_in_a_token_is_escaped(): void
    {
        $this->assertSame('/a~1b', Pointer::append('', 'a/b'));
    }

    public function test_a_tilde_is_escaped_before_a_slash(): void
    {
        $this->assertSame('/x/~0y', Pointer::append('/x', '~y'));
        $this->assertSame('/~01', Pointer::append('', '~1'));
    }

    public function test_a_space_is_kept_as_it_is(): void
    {
        $this->assertSame('/a b', Pointer::append('', 'a b'));
    }

    public function test_an_index_is_a_token(): void
    {
        $this->assertSame('/x/3', Pointer::append('/x', 3));
    }

    public function test_ancestry_is_by_whole_tokens(): void
    {
        $this->assertTrue(Pointer::isAncestor('/a', '/a/b'));
        $this->assertFalse(Pointer::isAncestor('/a', '/ab'));
        $this->assertTrue(Pointer::isAncestor('', '/a'));
        $this->assertFalse(Pointer::isAncestor('/a', '/a'));
        $this->assertFalse(Pointer::isAncestor('', ''));
    }
}
