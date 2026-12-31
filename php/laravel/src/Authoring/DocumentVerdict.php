<?php

namespace WebNubs\Laravel\Authoring;

use JsonSerializable;
use LogicException;

/**
 * What DocumentCheck found. `problems` is what is wrong; `unfinished` is what has not been filled in
 * yet. An app without drafts saves when ok(). An app with drafts can save when savable(), and needs
 * ok() before learners see the content.
 *
 * Encoded, it is the answer the editor's `problems` prop takes: `{ok: true}`, or
 * `{ok: false, message, problems: [{pointer, message}]}`.
 */
final readonly class DocumentVerdict implements JsonSerializable
{
    /**
     * @param  list<DocumentProblem>  $problems
     * @param  list<DocumentProblem>  $unfinished
     */
    public function __construct(
        public array $problems,
        public array $unfinished,
        private string $json,
        private ?object $document,
    ) {}

    /** Nothing is wrong and nothing is missing. */
    public function ok(): bool
    {
        return $this->problems === [] && $this->unfinished === [];
    }

    /** Nothing is wrong, though required fields may still be empty. */
    public function savable(): bool
    {
        return $this->problems === [];
    }

    /**
     * The document that was checked, as the JSON text to store. Store it as text: a model's `array`
     * cast would encode it a second time.
     *
     * @throws LogicException the document has problems, so it is not to be stored
     */
    public function json(): string
    {
        $this->document();

        return $this->json;
    }

    /**
     * The same document, decoded with objects kept as objects.
     *
     * @throws LogicException the document has problems, so it is not to be stored
     */
    public function document(): object
    {
        if (! $this->savable() || $this->document === null) {
            throw new LogicException('This document has problems, so there is nothing to store. Ask savable() or ok() first.');
        }

        return $this->document;
    }

    /** @return array{ok: true}|array{ok: false, message: string, problems: list<array{pointer: string, message: string}>} */
    public function jsonSerialize(): array
    {
        if ($this->ok()) {
            return ['ok' => true];
        }
        $all = [...$this->problems, ...$this->unfinished];

        return [
            'ok' => false,
            'message' => count($all) === 1 ? '1 thing needs fixing.' : count($all).' things need fixing.',
            'problems' => array_map(fn (DocumentProblem $p) => ['pointer' => $p->pointer, 'message' => $p->message], $all),
        ];
    }
}
