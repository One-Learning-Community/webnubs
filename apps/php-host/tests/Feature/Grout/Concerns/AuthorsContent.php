<?php

namespace Tests\Feature\Grout\Concerns;

use App\Grout\Runtime\RuntimeBuilds;
use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Support\Facades\File;
use Illuminate\Testing\TestResponse;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;
use WebNubs\Laravel\Validation\SlotFields;

/**
 * The author page's world, built per test under one temp base and removed in tearDown:
 *
 *  - authoring on, and `filesystems.disks.grout_authoring.root` pointed at `<base>/authoring`;
 *  - a studio build `<base>/public/studio/<STUDIO_BUILD>/{studio.js,studio.css}` recorded in
 *    `<base>/studio.json`, bound as `grout.studio.builds`, so no test ever reads the live record;
 *  - attachDistribution(), which stores a sample widget's REAL form schema and catalog from the
 *    workspace the way the installer stores them, with their real integrities, and records them.
 */
trait AuthorsContent
{
    use InstallsSampleModules;

    protected const STUDIO_BUILD = 'c0ffee00d00dfee1';

    protected string $authorBase;

    /** @var array<string, InstalledModule> keyed by logical path */
    protected array $modules = [];

    protected function setUpAuthoring(): void
    {
        $this->authorBase = sys_get_temp_dir().'/grout-author-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists("{$this->authorBase}/authoring");
        File::ensureDirectoryExists("{$this->authorBase}/public/studio/".self::STUDIO_BUILD);
        file_put_contents("{$this->authorBase}/public/studio/".self::STUDIO_BUILD.'/studio.js', "export {};\n");
        file_put_contents("{$this->authorBase}/public/studio/".self::STUDIO_BUILD.'/studio.css', ".x{}\n");
        file_put_contents("{$this->authorBase}/studio.json", json_encode(['build' => self::STUDIO_BUILD]));

        config([
            'grout.authoring.enabled' => true,
            'filesystems.disks.grout_authoring.root' => "{$this->authorBase}/authoring",
        ]);

        $this->app->instance('grout.studio.builds', $this->studioBuilds());
    }

    protected function tearDownAuthoring(): void
    {
        File::deleteDirectory($this->authorBase);
    }

    protected function studioBuilds(string $record = 'studio.json'): RuntimeBuilds
    {
        return new RuntimeBuilds(
            "{$this->authorBase}/public",
            'studio',
            "{$this->authorBase}/{$record}",
            "{$this->authorBase}/studio-incoming",
        );
    }

    /**
     * Store a sample widget's real form schema and English catalog as the installer would, and
     * record them against $module. Sets the module's config_version from the schema and its tag
     * set to []. $root is the workspace directory holding $widgetDir, `widgets` for every widget
     * in this repository.
     *
     * @return array{formSchema: InstalledModuleFile, catalog: InstalledModuleFile, migrations: ?InstalledModuleFile}
     */
    protected function attachDistribution(InstalledModule $module, string $widgetDir, ?string $migrations = null, string $root = 'widgets'): array
    {
        $dir = config('grout.workspace')."/{$root}/{$widgetDir}";
        $schema = (string) file_get_contents("{$dir}/form-schema.json");
        $catalog = (string) file_get_contents("{$dir}/authoring/en.json");

        $module->forceFill([
            'config_version' => json_decode($schema, false, 512, JSON_THROW_ON_ERROR)->configVersion,
            'custom_field_tags' => [],
            // Where config keeps slot ids, as the installer records it (FORM-058).
            'slot_fields' => SlotFields::of(json_decode($schema, false, 512, JSON_THROW_ON_ERROR)),
        ])->save();

        return [
            'formSchema' => $this->storeFile($module, FileRole::FormSchema, '', $schema),
            'catalog' => $this->storeFile($module, FileRole::Catalog, 'en', $catalog),
            'migrations' => $migrations === null ? null : $this->storeFile($module, FileRole::Migrations, '', $migrations),
        ];
    }

    protected function storeFile(InstalledModule $module, FileRole $role, string $locale, string $bytes): InstalledModuleFile
    {
        $hex = hash('sha256', $bytes);
        $stored = substr($hex, 0, 16).'/'.$role->storedName($locale);
        File::ensureDirectoryExists(config('filesystems.disks.grout_authoring.root').'/'.dirname($stored));
        file_put_contents(config('filesystems.disks.grout_authoring.root')."/{$stored}", $bytes);

        return InstalledModuleFile::create([
            'installed_module_id' => $module->id,
            'role' => $role,
            'locale' => $locale,
            'integrity' => "sha256-{$hex}",
            'stored_path' => $stored,
            'source_path' => $role->storedName($locale),
        ]);
    }

    /** Seeded demo content, every sample module installed, and the MCQ and container distributions attached. */
    protected function authorWorld(): void
    {
        $this->seed(DemoContentSeeder::class);
        $this->modules = $this->installSampleModules();
        $this->attachDistribution($this->modules['widgets/webnubs-widget-mcq.js'], 'mcq');
        $this->attachDistribution($this->modules['widgets/webnubs-widget-container.js'], 'container');
    }

    /** The author page's data block, decoded in OBJECT mode, so `{}` stays an object. */
    protected function authorData(string $html): object
    {
        preg_match('/<script type="application\/json" id="grout-author-data">(.*?)<\/script>/s', $html, $m);

        return json_decode($m[1] ?? 'null', false, 512, JSON_THROW_ON_ERROR);
    }

    /** One widget from the author page's `widgets`, by module path or URL: what the page's loadWidget answers. Null when it is not there. */
    protected function widgetOnPage(string $module, string $publicId = 'photosynthesis-demo'): ?object
    {
        $row = InstalledModule::current()->where('path', $module)->first();
        $key = $row === null ? $module : app(ModuleReferences::class)->for($row)['url'];

        return $this->authorData($this->get("/author/content/{$publicId}")->assertOk()->getContent())->widgets->{$key} ?? null;
    }

    /** Write other bytes over an installed form schema, so it no longer matches its install record. */
    protected function damageFormSchema(InstalledModule $module): void
    {
        $row = $module->files()->where('role', FileRole::FormSchema)->sole();
        file_put_contents(config('filesystems.disks.grout_authoring.root')."/{$row->stored_path}", '{"tampered":true}');
    }

    protected function putRaw(string $uri, string $raw, array $server = []): TestResponse
    {
        return $this->call('PUT', $uri, [], [], [], array_merge([
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $server), $raw);
    }

    protected static function rawWidgets(string $publicId): string
    {
        return (string) ContentInstance::query()->where('public_id', $publicId)->toBase()->value('widgets');
    }

    /** The photosynthesis MCQ's stored config, as an object-mode value. */
    protected static function mcqConfig(): object
    {
        return ContentInstance::where('public_id', 'photosynthesis-demo')->sole()->widgets[0]['config'];
    }
}
