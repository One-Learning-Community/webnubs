<?php

namespace Tests\Validation;

use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\Fields\MarkdownCheck;
use WebNubs\Laravel\Validation\Markdown\LinkTargets;
use WebNubs\Laravel\Validation\Markdown\MarkdownTier;
use WebNubs\Laravel\Validation\Markdown\Parsers;

final class MarkdownTest extends TestCase
{
    private static function block(string $md): array
    {
        return LinkTargets::of($md, MarkdownTier::Block);
    }

    private static function inline(string $md): array
    {
        return LinkTargets::of($md, MarkdownTier::Inline);
    }

    public function test_html_shaped_text_does_not_swallow_the_link_after_it(): void
    {
        $this->assertSame(['javascript:alert(1)'], self::block("<div>\n[x](javascript:alert(1))"));
    }

    public function test_a_reference_definition_target_is_found_with_its_character_references_decoded(): void
    {
        $this->assertContains('javascript:a', self::block("[x][r]\n\n[r]: &#106;avascript:a"));
    }

    public function test_an_unused_definition_is_found(): void
    {
        $this->assertSame(['http://a.example/'], self::block("prose\n\n[unused]: http://a.example/"));
    }

    public function test_only_the_first_definition_of_a_label_is_found(): void
    {
        $this->assertSame(['https://a.example/'], array_values(array_unique(self::block("[x][a]\n\n[a]: https://a.example/\n[A]: http://b.example/"))));
    }

    public function test_autolinks_are_off(): void
    {
        $this->assertSame([], self::block('<https://a.example>'));
        $this->assertSame([], self::block('www.example.org and https://example.org'));
    }

    public function test_a_link_shaped_code_span_is_not_a_link(): void
    {
        $this->assertSame([], self::block('`[x](http://a)`'));
        $this->assertSame([], self::block("```\n[x](http://a)\n```"));
    }

    public function test_an_image_source_is_found(): void
    {
        $this->assertSame(['http://a.example/i.png'], self::block('![i](http://a.example/i.png)'));
    }

    public function test_a_link_inside_a_table_cell_is_found(): void
    {
        $this->assertSame(['http://a.example/'], self::block("| a | b |\n|---|---|\n| [x](http://a.example/) | 2 |"));
    }

    public function test_the_inline_tier_has_no_definitions(): void
    {
        $this->assertSame([], self::inline('[r]: http://a'));
        $this->assertSame([], self::inline("[x][r]\n\n[r]: http://a"));
    }

    public function test_the_inline_tier_finds_a_link_behind_block_syntax(): void
    {
        $this->assertSame(['http://a'], self::inline("# h\n\n- [x](http://a)"));
    }

    public function test_the_inline_tier_does_not_join_a_link_across_a_blank_line(): void
    {
        $this->assertSame([], self::inline("[x\n\n](http://a)"));
    }

    public function test_the_check_ignores_a_value_that_is_not_a_string(): void
    {
        $this->assertNull(MarkdownCheck::check(3, MarkdownTier::Block));
    }

    public function test_the_block_tier_registers_exactly_these_parsers(): void
    {
        $this->assertSame([
            'block' => [
                'League\CommonMark\Extension\CommonMark\Parser\Block\BlockQuoteStartParser',
                'League\CommonMark\Extension\CommonMark\Parser\Block\FencedCodeStartParser',
                'League\CommonMark\Extension\CommonMark\Parser\Block\HeadingStartParser',
                'League\CommonMark\Extension\CommonMark\Parser\Block\IndentedCodeStartParser',
                'League\CommonMark\Extension\CommonMark\Parser\Block\ListBlockStartParser',
                'League\CommonMark\Extension\CommonMark\Parser\Block\ThematicBreakStartParser',
                'League\CommonMark\Extension\Table\TableStartParser',
                'League\CommonMark\Parser\Block\SkipLinesStartingWithLettersParser',
            ],
            'inline' => [
                'League\CommonMark\Delimiter\DelimiterParser',
                'League\CommonMark\Extension\CommonMark\Parser\Inline\BacktickParser',
                'League\CommonMark\Extension\CommonMark\Parser\Inline\BangParser',
                'League\CommonMark\Extension\CommonMark\Parser\Inline\CloseBracketParser',
                'League\CommonMark\Extension\CommonMark\Parser\Inline\EntityParser',
                'League\CommonMark\Extension\CommonMark\Parser\Inline\EscapableParser',
                'League\CommonMark\Extension\CommonMark\Parser\Inline\OpenBracketParser',
                'League\CommonMark\Extension\TaskList\TaskListItemMarkerParser',
                'League\CommonMark\Parser\Inline\NewlineParser',
            ],
        ], Parsers::registered(MarkdownTier::Block));
    }
}
