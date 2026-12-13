<?php

namespace WebNubs\Laravel\Validation\Markdown;

use League\CommonMark\Extension\CommonMark\Node\Inline\Image;
use League\CommonMark\Extension\CommonMark\Node\Inline\Link;
use League\CommonMark\Node\Block\Paragraph;
use League\CommonMark\Node\Node;
use League\CommonMark\Parser\InlineParserEngine;
use League\CommonMark\Parser\MarkdownParser;
use League\CommonMark\Reference\ReferenceMap;

/**
 * Every link destination, image source and reference-definition destination in a Markdown
 * value, decoded as the parser decodes them (character references resolved). For a label
 * defined twice, only the first definition, which is the one that renders (CommonMark; the
 * reference renderer `@webnubs/markdown-dom` agrees).
 */
final class LinkTargets
{
    /** @return list<string> */
    public static function of(string $markdown, MarkdownTier $tier): array
    {
        return $tier === MarkdownTier::Block ? self::block($markdown) : self::inline($markdown);
    }

    /** @return list<string> */
    private static function block(string $markdown): array
    {
        $document = (new MarkdownParser(Parsers::environment(MarkdownTier::Block)))->parse($markdown);

        $found = self::urlsIn($document);
        foreach ($document->getReferenceMap() as $reference) {
            $found[] = $reference->getDestination();
        }

        return $found;
    }

    /**
     * The inline tier: each paragraph (lines between blank lines) through the inline parser
     * alone, with an empty reference map, so no definition exists and no reference resolves,
     * as with micromark's `definition` construct disabled.
     *
     * @return list<string>
     */
    private static function inline(string $markdown): array
    {
        $engine = new InlineParserEngine(Parsers::environment(MarkdownTier::Inline), new ReferenceMap);
        $found = [];
        foreach (self::paragraphs($markdown) as $text) {
            $paragraph = new Paragraph;
            $engine->parse($text, $paragraph);
            array_push($found, ...self::urlsIn($paragraph));
        }

        return $found;
    }

    /** @return list<string> runs of non-blank lines, each line's leading whitespace removed */
    private static function paragraphs(string $markdown): array
    {
        $out = [];
        $current = [];
        foreach (preg_split('/\r\n|\r|\n/', $markdown) as $line) {
            if (trim($line, " \t") === '') {
                if ($current !== []) {
                    $out[] = implode("\n", $current);
                    $current = [];
                }

                continue;
            }
            $current[] = ltrim($line, " \t");
        }
        if ($current !== []) {
            $out[] = implode("\n", $current);
        }

        return $out;
    }

    /** @return list<string> */
    private static function urlsIn(Node $root): array
    {
        $found = [];
        foreach ($root->iterator() as $node) {
            if ($node instanceof Link || $node instanceof Image) {
                $found[] = $node->getUrl();
            }
        }

        return $found;
    }
}
