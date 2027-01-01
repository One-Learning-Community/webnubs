<?php

namespace WebNubs\Laravel\Authoring;

use JsonException;
use RuntimeException;
use WebNubs\Laravel\Delivery\Content\ModuleResolver;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Validation\Envelope\EnvelopeCheck;
use WebNubs\Laravel\Validation\NeedsAttention;
use WebNubs\Laravel\Validation\Settings\Explain;
use WebNubs\Laravel\Validation\Settings\SettingsProblem;

/**
 * The check an app's save route makes on what the editor sends: `{widgets, metadata?}`, whole.
 *
 * It takes the request's raw text (`$request->getContent()`), because Laravel's own input decoding
 * turns `{}` into `[]`, which damages settings. In order: the document's shape and each entry's, that
 * every widget is installed, that containers hold together, then each widget's settings against the
 * form schema of the version it is pinned to. Settings are checked only once the rest is sound, and
 * then every problem in every widget is reported, in the sentences the editor uses for the same rule:
 * the widget's own where it has one (FORM-067), and a plain one otherwise.
 *
 * This is for authoring only. The render path never constructs it (MIGRATE-011).
 */
final class DocumentCheck
{
    /** The deepest JSON a document may nest. */
    public const MAX_DEPTH = 64;

    public function __construct(
        private readonly ModuleResolver $modules,
        private readonly AuthoringFiles $files,
        private readonly EnvelopeCheck $envelope,
        private readonly NeedsAttention $needsAttention,
        private readonly WidgetCatalog $catalogs,
    ) {}

    /**
     * @param  string|null  $locale  the language of the widgets' own sentences; null for the app's own
     *
     * @throws CheckUnavailable a widget's installed form schema cannot be read or trusted, so nothing was decided
     */
    public function check(string $json, ?string $locale = null): DocumentVerdict
    {
        $locale ??= app()->getLocale();
        $document = self::decode($json);
        if ($document === null) {
            return new DocumentVerdict([new DocumentProblem('document:malformed', '', 'This is not content the editor made. It has to be a list of widgets, with nothing else but its metadata.')], [], $json, null);
        }
        if ($document->widgets === []) {
            return new DocumentVerdict([], [new DocumentProblem('document:empty', '/widgets', 'Choose a widget first.')], $json, $document);
        }

        $problems = [];
        $modules = [];
        foreach ($document->widgets as $index => $entry) {
            array_push($problems, ...EntryShape::problems($entry, $index));
            $modules[$index] = $this->modules->resolve($entry->module ?? null);
            if ($modules[$index] === null) {
                $problems[] = new DocumentProblem('document:module-not-installed', "/widgets/{$index}/module", 'This widget is not installed here, so it could not be shown. If it was updated or removed while you were editing, reload the page.', self::idAt($document, $index));
            }
        }
        if ($problems === []) {
            $problems = $this->structure($document, $modules);
        }
        if ($problems !== []) {
            return new DocumentVerdict($problems, [], $json, $document);
        }

        $unfinished = [];
        foreach ($document->widgets as $index => $entry) {
            [$broken, $missing] = $this->settings($entry, $index, $modules[$index], $document->metadata ?? null, $locale);
            array_push($problems, ...$broken);
            array_push($unfinished, ...$missing);
        }

        return new DocumentVerdict($problems, $unfinished, $json, $document);
    }

    /** The document, or null when the text is not one. */
    private static function decode(string $json): ?object
    {
        try {
            $document = json_decode($json, false, self::MAX_DEPTH, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return null;
        }

        $sound = is_object($document)
            && array_diff(array_keys(get_object_vars($document)), ['widgets', 'metadata']) === []
            && is_array($document->widgets ?? null)
            && array_all($document->widgets, fn (mixed $entry) => is_object($entry))
            && (! property_exists($document, 'metadata') || is_object($document->metadata));

        // A number too large for PHP reads as infinity, which no page could write out again.
        return $sound && json_encode($document) !== false ? $document : null;
    }

    /**
     * How the entries fit together, and each container's settings against its slots.
     *
     * @param  array<int, InstalledModule>  $modules  by entry index
     * @return list<DocumentProblem>
     */
    private function structure(object $document, array $modules): array
    {
        $fields = [];
        foreach ($document->widgets as $index => $entry) {
            $fields[spl_object_id($entry)] = $modules[$index]->slot_fields ?? [];
        }

        $problems = [];
        foreach ($document->widgets as $index => $entry) {
            if ($fields[spl_object_id($entry)] !== [] && ! property_exists($entry, 'slots')) {
                $problems[] = new DocumentProblem('document:container-without-slots', "/widgets/{$index}/slots", 'This widget holds others, so it needs a list of them, even an empty one.', self::idAt($document, $index));
            }
        }
        foreach ($this->envelope->check($document, fn (object $entry) => $fields[spl_object_id($entry)] ?? null)->faults as $fault) {
            $index = (int) (explode('/', $fault->pointer)[2] ?? 0);
            $problems[] = new DocumentProblem(self::ruleFor($fault->code), $fault->pointer, self::plain($fault->message), self::idAt($document, $index));
        }

        return $problems;
    }

    /**
     * One entry's settings: what is wrong with them, and what has no value yet. Settings with a
     * required field still empty are not checked further, since each empty field would be reported a
     * second time as an error.
     *
     * @return array{list<DocumentProblem>, list<DocumentProblem>}
     */
    private function settings(object $entry, int $index, InstalledModule $module, ?object $metadata, string $locale): array
    {
        if ($module->config_version === null) { // installed without a form schema, which FORM-001 permits
            return [[], []];
        }
        $at = "/widgets/{$index}";
        if ($entry->configVersion !== $module->config_version) {
            return [[new DocumentProblem('MIGRATE-035', "{$at}/configVersion",
                "The widget \"{$module->title}\" has been updated since this page was opened. Reload the page, then make your change again.", $entry->widgetId)], []];
        }

        $schema = $this->formSchema($module);
        $missing = $this->needsAttention->derive($entry->config, $schema);
        if ($missing !== []) {
            return [[], array_map(fn ($field) => new DocumentProblem('MIGRATE-044', "{$at}/config{$field->pointer}", 'This is required.', $entry->widgetId), $missing)];
        }

        return [array_map(
            fn (SettingsProblem $problem) => new DocumentProblem('FORM-055', "{$at}/config{$problem->pointer}", self::plain($problem->message), $entry->widgetId),
            Explain::explain($entry->config, $schema, $metadata, fn (string $key) => $this->catalogs->resolve($module, $locale, $key)),
        ), []];
    }

    /** @throws CheckUnavailable */
    private function formSchema(InstalledModule $module): object
    {
        $file = $this->files->file($module, FileRole::FormSchema)
            ?? throw new CheckUnavailable("The form schema of \"{$module->path}\" is not on record; reinstall the module.");
        try {
            $schema = json_decode($this->files->verifiedBytes($file), false, 512, JSON_THROW_ON_ERROR);
        } catch (RuntimeException|JsonException $e) {
            throw new CheckUnavailable($e->getMessage(), previous: $e);
        }

        return is_object($schema) ? $schema : throw new CheckUnavailable("The form schema of \"{$module->path}\" is not an object; reinstall the module.");
    }

    /** The rule each structure fault is refused under. */
    private static function ruleFor(string $code): string
    {
        return match (true) {
            $code === 'duplicate-widget-id' => 'ENVELOPE-007',
            in_array($code, ['duplicate-slot-id', 'dangling-slot', 'self-claim'], true) => 'ENVELOPE-031',
            $code === 'double-claim' => 'ENVELOPE-040',
            $code === 'claim-cycle' => 'ENVELOPE-047',
            $code === 'gate-aspect-not-observable' => 'CONTAINER-028',
            str_starts_with($code, 'gate') => 'ENVELOPE-035',
            default => "envelope:{$code}",
        };
    }

    /** A validator's sentence without its requirement numbers, which an author has no use for. */
    private static function plain(string $message): string
    {
        return (string) preg_replace(['/ No availability was decided \([A-Z]+-\d{3}\)\./', '/\s*\([A-Z]+-\d{3}[^)]*\)/'], '', $message);
    }

    private static function idAt(object $document, int $index): ?string
    {
        $id = $document->widgets[$index]->widgetId ?? null;

        return is_string($id) ? $id : null;
    }
}
