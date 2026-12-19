<?php

namespace App\Grout\Authoring;

use JsonException;
use WebNubs\Laravel\Validation\Envelope\EnvelopeCheck;
use WebNubs\Laravel\Validation\Envelope\EnvelopeFault;

/**
 * The author page's whole-envelope check: webnubs/laravel's EnvelopeCheck, the container
 * structure faults (ENVELOPE-042), gate faults (ENVELOPE-043) and, given where each module keeps its slot ids, the agreement faults (ENVELOPE-048) the learner page would refuse,
 * held to spec/cases/envelope/. A widget list that cannot be encoded is a ContentCheckFailed:
 * the check did not run, so nothing is written.
 */
readonly class StructureCheck
{
    public function __construct(private EnvelopeCheck $check) {}

    /**
     * @param  list<array<string, mixed>>  $widgets  the whole resulting widget list, configs in object mode
     * @param  (callable(object): (list<array{pattern: string, containers: bool}>|null))|null  $slotFieldsFor
     *                                                                                               where an entry's module keeps its slot ids (FORM-058); given, the agreement faults (ENVELOPE-048) are checked too
     * @return list<array{code: string, pointer: string, message: string}>
     *
     * @throws ContentCheckFailed
     */
    public function check(array $widgets, ?callable $slotFieldsFor = null): array
    {
        try {
            $envelope = json_decode(json_encode(['widgets' => array_values($widgets)], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR), false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new ContentCheckFailed("The server's structure check could not run, so nothing was saved: its input could not be encoded ({$e->getMessage()}).");
        }

        return array_map(fn (EnvelopeFault $f) => ['code' => $f->code, 'pointer' => $f->pointer, 'message' => $f->message], $this->check->check($envelope, $slotFieldsFor)->faults);
    }
}
