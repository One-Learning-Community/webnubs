<?php

namespace Tests\Feature\Grout\Concerns;

use App\Grout\Authoring\ContentCheckFailed;
use App\Grout\Authoring\StructureCheck;
use App\Models\ContentInstance;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Validation\Envelope\EnvelopeCheck;

/**
 * The author page's world, on top of AuthorsContent's: raw
 * requests in object mode, both envelope columns read as raw bytes, the conformance probe as an
 * installed module, element manifests stored as the installer stores them, and a stand-in for
 * the node structure check.
 */
trait ComposesContent
{
    use AuthorsContent;

    protected const JSON_FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;

    protected function postRaw(string $uri, string $raw, array $server = []): TestResponse
    {
        return $this->call('POST', $uri, [], [], [], array_merge([
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $server), $raw);
    }

    /** POST $body as JSON; an array encodes as a JSON object even when empty. */
    protected function op(string $uri, array|object $body = [], string $method = 'POST'): TestResponse
    {
        $raw = $body === [] ? '{}' : json_encode($body, self::JSON_FLAGS | JSON_THROW_ON_ERROR);

        return $method === 'PUT' ? $this->putRaw($uri, $raw) : $this->postRaw($uri, $raw);
    }

    /** The answer, decoded in object mode. */
    protected static function answer(TestResponse $response): object
    {
        return json_decode((string) $response->getContent(), false, 512, JSON_THROW_ON_ERROR);
    }

    /** @return array{widgets: ?string, draft_widgets: ?string} both envelope columns, as stored */
    protected static function columns(string $publicId): array
    {
        $row = DB::table('content_instances')->where('public_id', $publicId)->first(['widgets', 'draft_widgets']);

        return ['widgets' => $row?->widgets, 'draft_widgets' => $row?->draft_widgets];
    }

    /** Create content starting from $module through the route, and answer its public_id. */
    protected function createContent(string $title = 'Earth facts', string $module = 'widgets/webnubs-widget-mcq.js'): string
    {
        $answer = self::answer($this->op('/author/content', ['title' => $title, 'module' => $module])->assertOk());
        $this->assertTrue($answer->ok, json_encode($answer));

        return basename(parse_url($answer->url, PHP_URL_PATH));
    }

    /** The widgetId of the content's first authoring entry: the root a new content starts from. */
    protected static function rootWidgetId(string $publicId): string
    {
        return self::draft($publicId)[0]['widgetId'];
    }

    /** PUT the whole document, as the author page's editor does. */
    protected function saveDocument(string $publicId, array $widgets, ?object $metadata = null): TestResponse
    {
        $content = ['widgets' => $widgets];
        if ($metadata !== null) {
            $content['metadata'] = $metadata;
        }

        return $this->putRaw("/author/content/{$publicId}", json_encode(['content' => $content], self::JSON_FLAGS | JSON_THROW_ON_ERROR));
    }

    /** Save the authoring copy with one entry's config replaced. */
    protected function saveConfig(string $publicId, string $widgetId, mixed $config): TestResponse
    {
        $widgets = array_map(
            fn (array $entry) => $entry['widgetId'] === $widgetId ? ['config' => $config] + $entry : $entry,
            self::draft($publicId),
        );

        return $this->saveDocument($publicId, $widgets);
    }

    /** The editor's loadWidget answer for a module path or URL, decoded in object mode. */
    protected function widgetType(string $module): object
    {
        return self::answer($this->getJson('/author/widget-type?module='.rawurlencode($module))->assertOk());
    }

    /** Write a draft directly, as a fixture (never a request array). */
    protected static function setDraft(string $publicId, array $widgets): void
    {
        $content = ContentInstance::where('public_id', $publicId)->sole();
        $content->writeDraft($widgets);
        $content->save();
    }

    /** @return list<array<string, mixed>> the draft, object-mode decoded per entry */
    protected static function draft(string $publicId): array
    {
        return ContentInstance::where('public_id', $publicId)->sole()->authoringWidgets();
    }

    protected function installProbe(): InstalledModule
    {
        $path = 'widgets/grout-host-probe.js';
        $hex = hash('sha256', 'fixture:'.$path);

        return InstalledModule::create([
            'path' => $path,
            'name' => 'test-'.basename($path, '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath($path, $hex),
            'integrity' => 'sha256-'.$hex,
            'title' => 'grout-host-probe.js',
            'config_version' => null,
        ]);
    }

    /** Store a sample widget's real element manifest against $module, as the installer would. */
    protected function attachElementManifest(InstalledModule $module, string $widgetDir): void
    {
        $bytes = (string) file_get_contents(config('grout.workspace')."/widgets/{$widgetDir}/dist/custom-elements.json");
        $this->storeFile($module, FileRole::ElementManifest, '', $bytes);
    }

    /** A StructureCheck that cannot run, for the fail-closed cases. */
    protected function failingStructureCheck(): StructureCheck
    {
        return new readonly class(new EnvelopeCheck) extends StructureCheck
        {
            public function check(array $widgets, ?callable $slotFieldsFor = null): array
            {
                throw new ContentCheckFailed("The server's structure check could not run, so nothing was saved: a stand-in.");
            }
        };
    }

    protected function enforceCsrf(): void
    {
        $this->app->bind(PreventRequestForgery::class, fn ($app) => new class($app, $app['encrypter']) extends PreventRequestForgery
        {
            protected function runningUnitTests()
            {
                return false;
            }
        });
    }

    /** The one element with $id's text, whitespace collapsed. */
    protected static function text(string $html): string
    {
        return trim((string) preg_replace('/\s+/', ' ', strip_tags($html)));
    }

}
