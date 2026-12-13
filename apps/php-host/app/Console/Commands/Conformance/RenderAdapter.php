<?php

namespace App\Console\Commands\Conformance;

use App\Grout\ContentInstanceResolver;
use App\Models\ContentInstance;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Support\Facades\DB;
use stdClass;
use WebNubs\Laravel\Delivery\Page\ConfigVersionMismatch;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\FormSchemaGate;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The tier's `render` command (D-07): the content page's own render path, the package's
 * ViewerInputs,
 * whose MIGRATE-035 comparison refuses a page with ConfigVersionMismatch (ENVELOPE-005).
 *
 * The comparison has two operands, and each comes from where the page gets it:
 *  - the entry's `configVersion`, from the request's envelope, stored on a content instance the
 *    way this host stores content (module named by logical path);
 *  - the installed form schema's revision, from `webnubs_installed_modules.config_version`, which
 *    `webnubs:install` sets from the container's FormSchemaGate verdict. So this command asks the
 *    same gate about the request's form schema and records its verdict on a transient install row.
 *    A widget the request carries no form schema for gets a null revision, as a module installed
 *    without one does (FORM-001), and is not compared.
 * The transient row's served path and integrity are derived with the host's own
 * Installer::servedPath and Integrity from the logical path's sha256. They are inert for
 * MIGRATE-035 and exist only so ViewerInputs's derived-path check accepts the row.
 *
 * Everything runs inside a database transaction that is always rolled back, on an UNSAVED
 * content instance, so no row survives a request. The adapter compares no numbers itself:
 * ConfigVersionMismatch maps to `invalid` with its own message, and a return to `rendered`.
 * Anything else (ModuleNotInstalled, a gate that cannot run) propagates to a non-zero exit.
 */
#[Signature('grout:conformance:render')]
#[Description('Conformance adapter: ask the content page\'s ViewerInputs whether an envelope renders')]
class RenderAdapter extends AdapterCommand
{
    protected function answer(stdClass $request): array
    {
        if (($request->ask ?? null) !== 'render') {
            throw new MalformedRequest('"ask" must be "render".');
        }
        $envelope = $request->envelope ?? null;
        $schemas = $request->formSchemas ?? null;
        if (! $envelope instanceof stdClass || ! is_array($envelope->widgets ?? null) || ! $schemas instanceof stdClass) {
            throw new MalformedRequest('the request needs an "envelope" with a "widgets" list and a "formSchemas" object.');
        }

        $gate = $this->laravel->make(FormSchemaGate::class);

        DB::beginTransaction();
        try {
            $entries = [];
            foreach (array_values($envelope->widgets) as $n => $widget) {
                if (! $widget instanceof stdClass || ! is_string($widget->widgetId ?? null)) {
                    throw new MalformedRequest("envelope.widgets[{$n}] must be an object with a string widgetId.");
                }

                $path = "widgets/conformance-render-{$n}.js";
                $digest = hash('sha256', $path);
                InstalledModule::create([
                    'name' => "conformance-render-{$n}",
                    'disk' => config('webnubs.registry.module_disk'),
                    'externals' => [],
                    'path' => $path,
                    'served_path' => Installer::servedPath($path, $digest),
                    'integrity' => new Integrity(HashAlgorithm::Sha256, $digest),
                    'title' => $widget->widgetId,
                    'config_version' => $this->installedRevision($gate, $schemas, $widget->widgetId, $path),
                ]);

                $entries[] = ['module' => $path] + get_object_vars($widget);
            }

            $content = new ContentInstance([
                'public_id' => is_string($envelope->contentInstanceId ?? null) ? $envelope->contentInstanceId : 'conformance-render',
                'title' => 'Conformance render',
                'schema_version' => $envelope->schemaVersion ?? 1,
                'conformance' => true,
                'widgets' => $entries,
            ]);

            try {
                $this->laravel->make(ViewerInputs::class)->forContent(ContentInstanceResolver::published($content));
            } catch (ConfigVersionMismatch $e) {
                return ['outcome' => 'invalid', 'report' => $e->getMessage()];
            }

            return ['outcome' => 'rendered'];
        } finally {
            DB::rollBack();
        }
    }

    /** The gate's configVersion for this widget's form schema, as `webnubs:install` learns it. */
    private function installedRevision(FormSchemaGate $gate, stdClass $schemas, string $widgetId, string $path): ?int
    {
        if (! property_exists($schemas, $widgetId)) {
            return null;
        }

        $text = json_encode($schemas->{$widgetId}, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);

        return $gate->check([['file' => "form-schema.json ({$widgetId})", 'module' => $path, 'text' => $text]])[0]['configVersion'];
    }
}
