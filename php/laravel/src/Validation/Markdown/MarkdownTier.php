<?php

namespace WebNubs\Laravel\Validation\Markdown;

/** The two Markdown field tiers (TEXT-006): `markdown` and `markdown-inline`. */
enum MarkdownTier: string
{
    case Block = 'markdown';
    case Inline = 'markdown-inline';
}
