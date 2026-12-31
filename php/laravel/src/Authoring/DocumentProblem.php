<?php

namespace WebNubs\Laravel\Authoring;

/** One thing to fix in a document: which rule, where, and a sentence an author can act on. */
final readonly class DocumentProblem
{
    /**
     * @param  string  $rule  a requirement number or a `document:` or `envelope:` name, for logs and tests
     * @param  string  $pointer  an RFC 6901 pointer into the whole document, as the editor's `problems` prop reads it
     * @param  string|null  $widgetId  the widget it is about, when there is one
     */
    public function __construct(
        public string $rule,
        public string $pointer,
        public string $message,
        public ?string $widgetId = null,
    ) {}
}
