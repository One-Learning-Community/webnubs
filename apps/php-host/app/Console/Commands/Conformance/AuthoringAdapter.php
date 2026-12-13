<?php

namespace App\Console\Commands\Conformance;

use App\Grout\Authoring\ContentCheck;
use App\Grout\Authoring\EntryPublisher;
use App\Grout\Authoring\MigrationRunner;
use App\Models\ContentInstance;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Support\Facades\DB;
use stdClass;
use WebNubs\Laravel\Registry\FormSchemaGate;

/**
 * The tier's `authoring` command (D-06): the author page's three operations, each through the
 * service the page itself uses, resolved from the container.
 *
 *   open            MigrationRunner (the page's openEntry, from the entry's configVersion to the
 *                   installed revision), then ContentCheck's needs-attention over the result.
 *                   A document opens even when a field needs attention (MIGRATE-045).
 *   needsAttention  ContentCheck over the request's config.
 *   publish         EntryPublisher, the save AuthorController::update delegates to: the
 *                   MIGRATE-037 gate, ContentCheck's two gates and the one atomic write.
 *
 * The widget's form schema is the request's `formSchemas[widgetId]`, encoded once as canonical
 * JSON and used as the schema bytes everywhere. The installed revision is the container's
 * FormSchemaGate verdict over those bytes, as `webnubs:install` learns it. The adapter decides
 * nothing: it takes the entry the request names, calls the service, and maps its verdict.
 *
 * A publish runs inside a database transaction that is always rolled back, on a transient
 * content instance marked `conformance`, so nothing survives a request. The envelope it answers
 * with is the request's, the matching entry's config and configVersion replaced by the values
 * READ BACK from the row the write produced, before the rollback.
 */
#[Signature('grout:conformance:authoring')]
#[Description('Conformance adapter: open, needs-attention and publish through the author page\'s own services')]
class AuthoringAdapter extends AdapterCommand
{
    private const JSON = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR;

    protected function answer(stdClass $request): array
    {
        $ask = $request->ask ?? null;
        if (! in_array($ask, ['open', 'needsAttention', 'publish'], true)) {
            throw new MalformedRequest('"ask" must be "open", "needsAttention" or "publish".');
        }

        $widgetId = $request->widgetId ?? null;
        $envelope = $request->envelope ?? null;
        $schemas = $request->formSchemas ?? null;
        if (! is_string($widgetId) || ! $envelope instanceof stdClass || ! is_array($envelope->widgets ?? null)
            || ! $schemas instanceof stdClass) {
            throw new MalformedRequest('the request needs a string "widgetId", an "envelope" with a "widgets" list and a "formSchemas" object.');
        }

        $index = null;
        foreach ($envelope->widgets as $i => $widget) {
            if ($widget instanceof stdClass && ($widget->widgetId ?? null) === $widgetId) {
                $index = $i;
                break;
            }
        }
        if ($index === null || ! property_exists($schemas, $widgetId)) {
            throw new MalformedRequest("the envelope has no entry, or formSchemas no schema, for widget \"{$widgetId}\".");
        }
        $entry = $envelope->widgets[$index];

        $schemaText = json_encode($schemas->{$widgetId}, self::JSON);
        $installed = $this->laravel->make(FormSchemaGate::class)
            ->check([['file' => "form-schema.json ({$widgetId})", 'module' => "widgets/{$widgetId}", 'text' => $schemaText]])[0]['configVersion'];

        return match ($ask) {
            'open' => $this->open($request, $entry, $schemaText, $installed),
            'needsAttention' => $this->needsAttention($request, $schemaText),
            'publish' => $this->publish($request, $envelope, (int) $index, $schemaText, $installed),
        };
    }

    private function open(stdClass $request, stdClass $entry, string $schemaText, ?int $installed): array
    {
        $records = $request->recordsModules ?? null;
        $url = $records instanceof stdClass ? ($records->{$request->widgetId} ?? null) : null;
        if ($url !== null && ! is_string($url)) {
            throw new MalformedRequest('recordsModules must map a widget id to a URL string.');
        }

        $declared = $entry->configVersion ?? null;
        $opened = $this->laravel->make(MigrationRunner::class)->run($url, $entry->config ?? null, $declared, $installed);
        $check = $this->laravel->make(ContentCheck::class)->check($opened['config'], $schemaText);

        return [
            'outcome' => 'opened',
            'config' => $opened['config'],
            'declaredVersion' => $declared,
            'targetVersion' => $installed,
            'warnings' => $opened['warnings'],
            'needsAttention' => self::pointers($check['needsAttention']),
        ];
    }

    private function needsAttention(stdClass $request, string $schemaText): array
    {
        if (! property_exists($request, 'config')) {
            throw new MalformedRequest('the request carries no "config".');
        }
        $check = $this->laravel->make(ContentCheck::class)->check($request->config, $schemaText);

        return ['outcome' => 'needsAttention', 'fields' => self::pointers($check['needsAttention'])];
    }

    private function publish(stdClass $request, stdClass $envelope, int $index, string $schemaText, ?int $installed): array
    {
        if (! property_exists($request, 'config')) {
            throw new MalformedRequest('the request carries no "config".');
        }
        if ($installed === null) {
            throw new MalformedRequest('a publish needs the widget\'s form schema to declare a configVersion.');
        }

        // The host's stored shape names each entry's module by logical path.
        $entries = [];
        foreach (array_values($envelope->widgets) as $n => $widget) {
            $stored = get_object_vars($widget);
            $entries[] = array_key_exists('module', $stored) ? $stored : ['module' => "widgets/conformance-authoring-{$n}.js"] + $stored;
        }
        $modulePath = $entries[$index]['module'];
        $modulePath = is_string($modulePath) ? $modulePath : "widgets/conformance-authoring-{$index}.js";

        DB::beginTransaction();
        try {
            $content = ContentInstance::create([
                'public_id' => is_string($envelope->contentInstanceId ?? null) ? $envelope->contentInstanceId : 'conformance-authoring',
                'title' => 'Conformance authoring',
                'schema_version' => is_int($envelope->schemaVersion ?? null) ? $envelope->schemaVersion : 1,
                'conformance' => true,
                'widgets' => $entries,
            ]);

            $result = $this->laravel->make(EntryPublisher::class)
                ->publish($content, $request->widgetId, $request->config, $installed, $installed, $modulePath, $schemaText);

            if (! $result['ok']) {
                return $result['reason'] === 'needs-attention'
                    ? ['outcome' => 'refused', 'envelope' => null, 'needsAttention' => self::pointers($result['problems'])]
                    : ['outcome' => 'refused', 'envelope' => null, 'needsAttention' => [], 'report' => json_encode($result, self::JSON)];
            }

            $written = ContentInstance::query()->whereKey($content->getKey())->sole()->widgets[$index];
            $published = clone $envelope;
            $published->widgets = array_values($envelope->widgets);
            $published->widgets[$index] = (object) [
                ...get_object_vars($envelope->widgets[$index]),
                'config' => $written['config'],
                'configVersion' => $written['configVersion'],
            ];

            return ['outcome' => 'published', 'envelope' => $published];
        } finally {
            DB::rollBack();
        }
    }

    /**
     * @param  list<array{pointer: string}>  $entries
     * @return list<array{pointer: string}>
     */
    private static function pointers(array $entries): array
    {
        return array_map(fn (array $e) => ['pointer' => $e['pointer']], $entries);
    }
}
