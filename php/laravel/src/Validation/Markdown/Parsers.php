<?php

namespace WebNubs\Laravel\Validation\Markdown;

use League\CommonMark\Environment\Environment;
use League\CommonMark\Environment\EnvironmentBuilderInterface;
use League\CommonMark\Extension\CommonMark\CommonMarkCoreExtension;
use League\CommonMark\Extension\ConfigurableExtensionInterface;
use League\Config\ConfigurationBuilderInterface;
use League\CommonMark\Extension\CommonMark\Delimiter\Processor\EmphasisDelimiterProcessor;
use League\CommonMark\Extension\CommonMark\Parser\Block as CoreBlock;
use League\CommonMark\Extension\CommonMark\Parser\Inline as CoreInline;
use League\CommonMark\Extension\Strikethrough\StrikethroughExtension;
use League\CommonMark\Extension\Table\TableExtension;
use League\CommonMark\Extension\TaskList\TaskListExtension;
use League\CommonMark\Parser\Inline\NewlineParser;

/**
 * The CommonMark environments for the two tiers, built by hand so that what micromark's
 * configuration in `@webnubs/markdown` (`src/tiers.js`) disables is never registered here:
 * no HTML block, no inline HTML, no autolink, and of GFM only tables, strikethrough and task
 * lists (no autolink literals). Nothing is filtered after parsing; a construct that is not
 * registered cannot produce a node.
 *
 * The inline tier also drops every block construct. A reference definition is not a parser in
 * league/commonmark (the paragraph parser reads it), so the inline tier is not parsed as a
 * document at all: LinkTargets runs the inline parser over each paragraph with no definitions.
 */
final class Parsers
{
    /** @var array<string, Environment> */
    private static array $environments = [];

    public static function environment(MarkdownTier $tier): Environment
    {
        return self::$environments[$tier->value] ??= self::build($tier);
    }

    /**
     * The registered parser classes, sorted, so a test can pin them: a league/commonmark upgrade
     * that adds a construct then fails loudly instead of widening what a field accepts.
     *
     * @return array{block: list<string>, inline: list<string>}
     */
    public static function registered(MarkdownTier $tier): array
    {
        $environment = self::environment($tier);
        $block = array_map(fn ($p) => $p::class, iterator_to_array($environment->getBlockStartParsers(), false));
        $inline = array_map(fn ($p) => $p::class, iterator_to_array($environment->getInlineParsers(), false));
        sort($block);
        sort($inline);

        return ['block' => $block, 'inline' => $inline];
    }

    private static function build(MarkdownTier $tier): Environment
    {
        $environment = new Environment(['max_nesting_level' => 100]);

        // The core extension's configuration schema without the core extension: its parsers
        // read `commonmark/*` options, but registering it would register HTML and autolinks.
        $environment->addExtension(new class implements ConfigurableExtensionInterface
        {
            public function configureSchema(ConfigurationBuilderInterface $builder): void
            {
                (new CommonMarkCoreExtension)->configureSchema($builder);
            }

            public function register(EnvironmentBuilderInterface $environment): void {}
        });

        if ($tier === MarkdownTier::Block) {
            $environment
                ->addBlockStartParser(new CoreBlock\BlockQuoteStartParser, 70)
                ->addBlockStartParser(new CoreBlock\HeadingStartParser, 60)
                ->addBlockStartParser(new CoreBlock\FencedCodeStartParser, 50)
                ->addBlockStartParser(new CoreBlock\ThematicBreakStartParser, 20)
                ->addBlockStartParser(new CoreBlock\ListBlockStartParser, 10)
                ->addBlockStartParser(new CoreBlock\IndentedCodeStartParser, -100);
        }

        $environment
            ->addInlineParser(new NewlineParser, 200)
            ->addInlineParser(new CoreInline\BacktickParser, 150)
            ->addInlineParser(new CoreInline\EscapableParser, 80)
            ->addInlineParser(new CoreInline\EntityParser, 70)
            ->addInlineParser(new CoreInline\CloseBracketParser, 30)
            ->addInlineParser(new CoreInline\OpenBracketParser, 20)
            ->addInlineParser(new CoreInline\BangParser, 10)
            ->addDelimiterProcessor(new EmphasisDelimiterProcessor('*'))
            ->addDelimiterProcessor(new EmphasisDelimiterProcessor('_'))
            ->addExtension(new StrikethroughExtension);

        if ($tier === MarkdownTier::Block) {
            $environment->addExtension(new TableExtension)->addExtension(new TaskListExtension);
        }

        return $environment;
    }
}
