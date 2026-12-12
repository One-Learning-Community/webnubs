<?php

namespace Tests\Feature\Grout;

use App\Grout\Runtime\RuntimeBuilds;
use App\Models\InstalledModule;
use App\Models\InstalledModuleFile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\InstallsDistributions;
use Tests\TestCase;

/**
 * A widget DISTRIBUTION installs: the module plus the files an authoring surface reads. Every
 * file is hash-verified before anything is placed, the form schema passes the install gate
 * (real node, the workspace's @webnubs/form-schema), non-module files land content-addressed
 * under a PRIVATE authoring root, and each is recorded in `installed_module_files`.
 *
 * Temp roots only (InstallsDistributions). Every refusal asserts a failed command, both tables
 * empty and no entries in the public, authoring and staging roots, or, where a prior install
 * exists, that its rows and files are unchanged.
 */
class DistributionInstallTest extends TestCase
{
    use InstallsDistributions;
    use RefreshDatabase;

    protected const MODULE = 'export const w = 1;';

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
        $this->write('w.js', self::MODULE);
        // What the author page's AuthoringFiles reads is what the installer placed.
        config(['grout.authoring_root' => $this->authoring]);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    // ---------------------------------------------------------------- Task 1 (tracer)

    #[Test]
    public function t1_a_form_schema_installs_verified_gated_stored_privately_and_recorded(): void
    {
        $schema = $this->write('form-schema.json', self::schemaJson(3));
        $manifest = $this->manifest([$this->module('widgets/w.js', 'w.js', [
            $this->file('form-schema', 'form-schema.json'),
        ])]);

        [$exit, $output] = $this->install(['--manifest' => $manifest]);

        $this->assertSame(0, $exit, $output);
        $hex = substr(hash('sha256', $schema), 0, 16);
        $this->assertFileExists("{$this->authoring}/{$hex}/form-schema.json");
        $this->assertSame($schema, file_get_contents("{$this->authoring}/{$hex}/form-schema.json"));

        $moduleHex = substr(hash('sha256', self::MODULE), 0, 16);
        $this->assertSame(['widgets', "widgets/{$moduleHex}", "widgets/{$moduleHex}/w.js"], self::entriesUnder($this->publicRoot));
        $this->assertSame([], self::entriesUnder($this->staging));

        $this->assertDatabaseCount('installed_modules', 1);
        $module = InstalledModule::firstWhere('path', 'widgets/w.js');
        $this->assertSame(3, $module->config_version);

        $this->assertDatabaseCount('installed_module_files', 1);
        $this->assertDatabaseHas('installed_module_files', [
            'installed_module_id' => $module->id,
            'role' => 'form-schema',
            'locale' => '',
            'integrity' => 'sha256-'.hash('sha256', $schema),
            'stored_path' => "{$hex}/form-schema.json",
            'source_path' => 'form-schema.json',
        ]);
    }

    #[Test]
    public function t2_the_installed_config_version_reaches_the_page_manifest(): void
    {
        $this->write('form-schema.json', self::schemaJson(3));
        $manifest = $this->manifest([$this->module('widgets/w.js', 'w.js', [
            $this->file('form-schema', 'form-schema.json'),
        ])]);
        [$exit, $output] = $this->install(['--manifest' => $manifest]);
        $this->assertSame(0, $exit, $output);

        $this->createContent('dist-demo', [['widgetId' => 'w-1', 'module' => 'widgets/w.js', 'config' => (object) ['a' => 'x'], 'configVersion' => 3]]);

        $boot = $this->groutData($this->get('/content/dist-demo')->assertOk()->getContent());

        $this->assertSame(
            ['title' => 'w.js', 'configVersion' => 3],
            $boot['manifest']['sha256-'.hash('sha256', self::MODULE)],
        );
    }

    #[Test]
    public function t3_a_nested_pattern_is_refused_naming_the_file_the_rule_and_both_pointers(): void
    {
        $this->write('form-schema.json', json_encode([
            'configVersion' => 1,
            'type' => 'object',
            'properties' => ['a' => ['type' => 'array', 'items' => ['$defs' => ['d' => [
                'patternProperties' => ['^x' => ['type' => 'string', 'pattern' => '^a+$']],
            ]]]]],
        ]));
        $manifest = $this->manifest([$this->module('widgets/w.js', 'w.js', [
            $this->file('form-schema', 'form-schema.json'),
        ])]);

        [$exit, $output] = $this->install(['--manifest' => $manifest]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('form-schema.json', $output);
        $this->assertStringContainsString('FORM-041', $output);
        $this->assertStringContainsString('FORM-041 at /properties/a/items/$defs/d/patternProperties:', $output);
        $this->assertStringContainsString('FORM-041 at /properties/a/items/$defs/d/patternProperties/^x/pattern:', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function t4_a_form_schema_hash_mismatch_is_refused_naming_the_file_and_requirements(): void
    {
        $this->write('form-schema.json', self::schemaJson(1));
        $manifest = $this->manifest([$this->module('widgets/w.js', 'w.js', [
            $this->file('form-schema', 'form-schema.json', integrity: 'sha256-'.hash('sha256', 'not these bytes')),
        ])]);

        [$exit, $output] = $this->install(['--manifest' => $manifest]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('form-schema.json', $output);
        $this->assertStringContainsString('FORM-002', $output);
        $this->assertStringContainsString('INTEGRITY-002', $output);
        $this->assertNothingInstalled();
    }

    // ---------------------------------------------------------------- Task 2: every role

    #[Test]
    public function a_catalog_a_schema_and_an_element_manifest_all_verify_and_are_stored_by_canonical_name(): void
    {
        $catalog = $this->write('authoring/en.json', '{"a.label":"A"}');
        $schema = $this->write('form-schema.json', self::schemaJson(1));
        $elements = $this->write('dist/custom-elements.json', self::elementManifest());

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('element-manifest', 'dist/custom-elements.json'),
            $this->file('form-schema', 'form-schema.json'),
            $this->file('catalog', 'authoring/en.json', locale: 'en'),
        ])])]);

        $this->assertSame(0, $exit, $output);
        $expected = [
            ['element-manifest', '', $elements, 'custom-elements.json', 'dist/custom-elements.json'],
            ['form-schema', '', $schema, 'form-schema.json', 'form-schema.json'],
            ['catalog', 'en', $catalog, 'en.json', 'authoring/en.json'],
        ];
        foreach ($expected as [$role, $locale, $bytes, $name, $sourcePath]) {
            $stored = substr(hash('sha256', $bytes), 0, 16)."/{$name}";
            $this->assertSame($bytes, file_get_contents("{$this->authoring}/{$stored}"), $role);
            $this->assertDatabaseHas('installed_module_files', [
                'role' => $role, 'locale' => $locale, 'stored_path' => $stored, 'source_path' => $sourcePath,
                'integrity' => 'sha256-'.hash('sha256', $bytes),
            ]);
        }
        $this->assertDatabaseCount('installed_module_files', 3);
        $this->assertNull(InstalledModule::first()->source);
    }

    #[Test]
    public function a_catalog_in_a_directory_of_any_name_installs_because_the_host_does_not_care_about_the_folder(): void
    {
        $catalog = $this->write('lang/en.json', '{"a.label":"A"}');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('catalog', 'lang/en.json', locale: 'en'),
        ])])]);

        $this->assertSame(0, $exit, $output);
        $stored = substr(hash('sha256', $catalog), 0, 16).'/en.json';
        $this->assertSame($catalog, file_get_contents("{$this->authoring}/{$stored}"));
        $this->assertDatabaseHas('installed_module_files', [
            'role' => 'catalog', 'locale' => 'en', 'stored_path' => $stored, 'source_path' => 'lang/en.json',
        ]);
    }

    #[Test]
    public function a_catalog_hash_mismatch_in_a_two_module_manifest_refuses_the_whole_install(): void
    {
        $this->write('b/b.js', 'export const b = 1;');
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('b/form-schema.json', self::schemaJson(2));
        $this->write('authoring/en.json', '{"a.label":"A"}');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([
            $this->module('widgets/w.js', null, [$this->file('form-schema', 'form-schema.json')]),
            $this->module('widgets/b.js', 'b/b.js', [
                $this->file('form-schema', 'b/form-schema.json'),
                $this->file('catalog', 'authoring/en.json', integrity: 'sha256-'.hash('sha256', '{}'), locale: 'en'),
            ]),
        ])]);

        $this->assertNotSame(0, $exit);
        foreach (['authoring/en.json', 'catalog', 'FORM-029', 'INTEGRITY-002'] as $needle) {
            $this->assertStringContainsString($needle, $output);
        }
        $this->assertNothingInstalled();
    }

    /** @return array<string, array{string, string}> catalog bytes => expected refusal */
    public static function badCatalogs(): array
    {
        return [
            'a number value' => ['{"a":"x","b":1}', 'FORM-028 at /b:'],
            'an object value' => ['{"a":{"b":"c"}}', 'FORM-028 at /a:'],
            'a key needing escapes' => ['{"x/y~z":null}', 'FORM-028 at /x~1y~0z:'],
            'a list' => ['["z"]', 'FORM-028 at (document root):'],
            'a string' => ['"z"', 'FORM-028 at (document root):'],
            'not JSON' => ['{', 'FORM-028 at (document root):'],
        ];
    }

    #[Test]
    #[DataProvider('badCatalogs')]
    public function a_catalog_that_is_not_a_flat_string_map_is_refused(string $bytes, string $expected): void
    {
        $this->write('authoring/en.json', $bytes);

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('catalog', 'authoring/en.json', locale: 'en'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString("authoring/en.json of widgets/w.js: {$expected}", $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_numeric_keyed_catalog_is_an_object_and_is_accepted(): void
    {
        $this->write('authoring/en.json', '{"0":"z"}');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('catalog', 'authoring/en.json', locale: 'en'),
        ])])]);

        $this->assertSame(0, $exit, $output);
        $this->assertDatabaseHas('installed_module_files', ['role' => 'catalog', 'locale' => 'en']);
    }

    #[Test]
    public function the_custom_field_tag_set_is_the_element_manifests_definitions(): void
    {
        $this->write('custom-elements.json', self::elementManifest(['acme-hotspot-picker']));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('element-manifest', 'custom-elements.json'),
        ])])]);

        $this->assertSame(0, $exit, $output);
        $this->assertSame(['acme-hotspot-picker'], InstalledModule::first()->custom_field_tags);
        $this->assertStringContainsString('acme-hotspot-picker', $output);
    }

    #[Test]
    public function an_element_manifest_with_no_definitions_stores_an_empty_set_and_none_stores_null(): void
    {
        $this->write('custom-elements.json', self::elementManifest());
        $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('element-manifest', 'custom-elements.json'),
        ])])]);
        $this->assertSame([], InstalledModule::first()->custom_field_tags);

        $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null)])]);
        $this->assertNull(InstalledModule::first()->custom_field_tags);
    }

    #[Test]
    public function the_installed_module_carries_the_tokens_its_element_manifest_declares(): void
    {
        // MODULE-031 and MODULE-032: the declarations come from the manifest's verified bytes,
        // once, kept to name, syntax and default, and only for syntaxes the spec knows.
        $this->write('custom-elements.json', json_encode([
            'schemaVersion' => '2.1.0',
            'modules' => [[
                'kind' => 'javascript-module',
                'path' => 'src/index.js',
                'declarations' => [[
                    'kind' => 'class',
                    'name' => 'WidgetClass',
                    'customElement' => true,
                    'cssProperties' => [
                        ['name' => '--a', 'syntax' => '<color>', 'default' => '#000', 'description' => 'A.'],
                        ['name' => '--b', 'syntax' => '<length>', 'default' => '8px'],
                        ['name' => '--c', 'syntax' => '<url>', 'default' => 'x'],
                        ['name' => 'd', 'syntax' => '<color>', 'default' => '#000'],
                    ],
                ]],
            ]],
        ]));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('element-manifest', 'custom-elements.json'),
        ])])]);

        $this->assertSame(0, $exit, $output);
        $this->assertSame([
            ['name' => '--a', 'syntax' => '<color>', 'default' => '#000', 'description' => 'A.'],
            ['name' => '--b', 'syntax' => '<length>', 'default' => '8px'],
        ], InstalledModule::first()->tokens);
    }

    #[Test]
    public function a_module_with_no_element_manifest_or_no_cssproperties_carries_no_tokens(): void
    {
        $this->write('custom-elements.json', self::elementManifest(['acme-hotspot-picker']));
        $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('element-manifest', 'custom-elements.json'),
        ])])]);
        $this->assertNull(InstalledModule::first()->tokens);

        $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null)])]);
        $this->assertNull(InstalledModule::first()->tokens);
    }

    /** @return array<string, array{string}> */
    public static function badDefinitionNames(): array
    {
        return ['no hyphen' => ['picker'], 'reserved' => ['font-face'], 'uppercase' => ['Acme-picker']];
    }

    #[Test]
    #[DataProvider('badDefinitionNames')]
    public function a_definition_that_is_not_a_valid_custom_element_name_is_refused(string $name): void
    {
        $this->write('custom-elements.json', self::elementManifest([$name]));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('element-manifest', 'custom-elements.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('custom-elements.json of widgets/w.js: AUTHORING-004 at /modules/1/exports/1/name:', $output);
        $this->assertStringContainsString($name, $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function an_element_manifest_with_no_modules_array_is_refused(): void
    {
        $this->write('custom-elements.json', '{"schemaVersion":"1.0.0"}');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('element-manifest', 'custom-elements.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('custom-elements.json of widgets/w.js: AUTHORING-004 at (document root):', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_migrations_entry_is_stored_privately_and_never_reaches_the_render_path(): void
    {
        $migrations = $this->write('migrations.js', 'export const migrations = [{ from: 1, to: 2 }];');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('migrations', 'migrations.js'),
        ])])]);
        $this->assertSame(0, $exit, $output);

        $sha = hash('sha256', $migrations);
        $stored = substr($sha, 0, 16).'/migrations.js';
        $this->assertSame($migrations, file_get_contents("{$this->authoring}/{$stored}"));
        $this->assertDatabaseHas('installed_module_files', ['role' => 'migrations', 'stored_path' => $stored, 'source_path' => 'migrations.js']);
        $moduleHex = substr(hash('sha256', self::MODULE), 0, 16);
        $this->assertSame(['widgets', "widgets/{$moduleHex}", "widgets/{$moduleHex}/w.js"], self::entriesUnder($this->publicRoot));

        // MIGRATE-011: the render path reads no file row and emits no trace of the file, with
        // the author page switched on as much as off.
        config(['grout.authoring.enabled' => true]);
        $this->createContent('m-demo', [['widgetId' => 'w-1', 'module' => 'widgets/w.js', 'config' => (object) [], 'configVersion' => 1]]);
        $queries = [];
        DB::listen(function ($query) use (&$queries) {
            $queries[] = $query->sql;
        });

        $body = $this->get('/content/m-demo')->assertOk()->getContent();

        $this->assertNotEmpty($queries);
        foreach ($queries as $sql) {
            $this->assertStringNotContainsString('installed_module_files', $sql);
        }
        foreach ([$sha, substr($sha, 0, 16), $stored, 'migrations.js'] as $trace) {
            $this->assertStringNotContainsString($trace, $body);
        }
    }

    #[Test]
    public function with_a_form_schema_and_migrations_installed_only_the_author_page_references_the_migrations_entry(): void
    {
        $this->write('form-schema.json', self::schemaJson(1));
        $migrations = $this->write('migrations.js', 'export const migrations = [];');
        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json'),
            $this->file('migrations', 'migrations.js'),
        ])])]);
        $this->assertSame(0, $exit, $output);

        config(['grout.authoring.enabled' => true]);
        $studio = "{$this->base}/studio-build";
        File::ensureDirectoryExists("{$studio}/public/studio/0123456789abcdef");
        file_put_contents("{$studio}/public/studio/0123456789abcdef/studio.js", '');
        file_put_contents("{$studio}/studio.json", json_encode(['build' => '0123456789abcdef']));
        $this->app->instance('grout.studio.builds', new RuntimeBuilds("{$studio}/public", 'studio', "{$studio}/studio.json", "{$studio}/incoming"));

        $sha = hash('sha256', $migrations);
        $hex = substr($sha, 0, 16);
        $stored = "{$hex}/migrations.js";
        $this->createContent('m-demo', [['widgetId' => 'w-1', 'module' => 'widgets/w.js', 'config' => (object) ['a' => 'x'], 'configVersion' => 1]]);

        $queries = [];
        DB::listen(function ($query) use (&$queries) {
            $queries[] = $query->sql;
        });
        $body = $this->get('/content/m-demo')->assertOk()->getContent();

        $this->assertNotEmpty($queries);
        foreach ($queries as $sql) {
            $this->assertStringNotContainsString('installed_module_files', $sql);
        }
        foreach ([$sha, $hex, $stored, 'migrations.js', '/author/files/'] as $trace) {
            $this->assertStringNotContainsString($trace, $body);
        }
        $this->assertStringContainsString('/author/content/m-demo/widgets/w-1', $body, 'the content page links its author page');

        $page = $this->get('/author/content/m-demo/widgets/w-1')->assertOk()->getContent();
        preg_match('/<script type="application\/json" id="grout-author-data">(.*?)<\/script>/s', $page, $m);
        $url = json_decode($m[1])->files->migrations;
        $module = InstalledModule::where('path', 'widgets/w.js')->sole();
        $this->assertSame(url("/author/files/{$module->id}/migrations/-/{$hex}"), $url);

        $response = $this->get($url)->assertOk();
        $this->assertSame('text/javascript; charset=utf-8', $response->headers->get('Content-Type'));
        $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        $this->assertSame($migrations, $response->getContent());

        $this->get("/author/files/{$module->id}/migrations/-/0123456789abcdef")->assertNotFound();
    }

    /** @return array<string, array{string, string}> role, path */
    public static function unsafePaths(): array
    {
        return [
            'parent segment' => ['form-schema', '../x.json'],
            'absolute' => ['form-schema', '/etc/x.json'],
            'empty segment' => ['form-schema', 'a//b.json'],
            'dot-leading' => ['form-schema', '.hidden.json'],
            'dot segment' => ['form-schema', './x.json'],
            'backslash' => ['form-schema', 'a\\b.json'],
            'NUL' => ['form-schema', "a\0b.json"],
            'script for a JSON role' => ['form-schema', 'x.js'],
            'JSON for migrations' => ['migrations', 'm.json'],
            'empty' => ['catalog', ''],
        ];
    }

    #[Test]
    #[DataProvider('unsafePaths')]
    public function an_unsafe_file_path_is_refused_naming_it(string $role, string $path): void
    {
        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file($role, $path, 'sha256-'.hash('sha256', 'x'), $role === 'catalog' ? 'en' : null),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString(json_encode($path, JSON_UNESCAPED_SLASHES), $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_symlink_inside_from_pointing_outside_it_is_refused(): void
    {
        $this->write('outside.json', self::schemaJson(1), $this->base);
        symlink("{$this->base}/outside.json", "{$this->source}/link.json");

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'link.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('"link.json"', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_symlinked_directory_escaping_from_is_refused(): void
    {
        $this->write('outside/x.json', self::schemaJson(1), $this->base);
        symlink("{$this->base}/outside", "{$this->source}/sub");

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'sub/x.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('"sub/x.json"', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_module_source_outside_from_is_refused(): void
    {
        $this->write('w.js', self::MODULE, $this->base);

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([
            $this->module('widgets/w.js', '../w.js', integrity: 'sha256-'.hash('sha256', self::MODULE)),
        ])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('"../w.js"', $output);
        $this->assertNothingInstalled();
    }

    /** @return array<string, array{string}> */
    public static function unsafeLocales(): array
    {
        return ['traversal' => ['../../x'], 'uppercase' => ['EN'], 'empty' => [''], 'underscore' => ['en_GB']];
    }

    #[Test]
    #[DataProvider('unsafeLocales')]
    public function an_unsafe_locale_is_refused(string $locale): void
    {
        $this->write('authoring/en.json', '{"a":"A"}');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('catalog', 'authoring/en.json', locale: $locale),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('locale '.json_encode($locale, JSON_UNESCAPED_SLASHES), $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_locale_on_a_non_catalog_role_is_refused(): void
    {
        $this->write('form-schema.json', self::schemaJson(1));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json', locale: 'en'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('only a catalog carries a "locale"', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function two_form_schemas_for_one_module_are_refused(): void
    {
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('other.json', self::schemaJson(2));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json'),
            $this->file('form-schema', 'other.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('more than one form-schema', $output);
        $this->assertStringContainsString('widgets/w.js', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function two_catalogs_for_one_locale_are_refused(): void
    {
        $this->write('authoring/en.json', '{"a":"A"}');
        $this->write('authoring/en-2.json', '{"a":"B"}');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('catalog', 'authoring/en.json', locale: 'en'),
            $this->file('catalog', 'authoring/en-2.json', locale: 'en'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('more than one catalog for locale "en"', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function an_unknown_file_role_is_refused(): void
    {
        $this->write('README.json', '{}');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('readme', 'README.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('role "readme"', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_module_entry_with_another_role_is_refused(): void
    {
        [$exit, $output] = $this->install(['--manifest' => $this->manifest([
            ['role' => 'catalog', ...$this->module('widgets/w.js', null)],
        ])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('"role" is "catalog"', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_json_file_over_the_cap_is_refused_before_it_is_hashed(): void
    {
        $this->write('authoring/en.json', '{"a":"'.str_repeat('x', 1048576).'"}');

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('catalog', 'authoring/en.json', integrity: 'sha256-'.hash('sha256', 'not these bytes'), locale: 'en'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('1048576', $output);
        $this->assertStringNotContainsString('mismatch', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function different_bytes_at_a_files_digest_path_are_refused_and_the_module_placed_this_run_is_removed(): void
    {
        $catalog = $this->write('authoring/en.json', '{"a":"A"}');
        $planted = "{$this->authoring}/".substr(hash('sha256', $catalog), 0, 16).'/en.json';
        $this->write(basename($planted), '{"a":"someone else"}', dirname($planted));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('catalog', 'authoring/en.json', locale: 'en'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('never overwritten', $output);
        $this->assertSame('{"a":"someone else"}', file_get_contents($planted));
        $this->assertSame([], self::entriesUnder($this->publicRoot));
        $this->assertDatabaseCount('installed_modules', 0);
        $this->assertDatabaseCount('installed_module_files', 0);
    }

    #[Test]
    public function reinstalling_identical_bytes_changes_no_mtime_in_the_authoring_root(): void
    {
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('authoring/en.json', '{"a":"A"}');
        $manifest = $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json'),
            $this->file('catalog', 'authoring/en.json', locale: 'en'),
        ])]);
        $this->assertSame(0, $this->install(['--manifest' => $manifest])[0]);

        $files = File::allFiles($this->authoring);
        $this->assertCount(2, $files);
        $backdated = time() - 3600;
        foreach ($files as $f) {
            touch($f->getPathname(), $backdated);
        }

        [$exit, $output] = $this->install(['--manifest' => $manifest]);
        $this->assertSame(0, $exit, $output);
        clearstatcache();

        foreach ($files as $f) {
            $this->assertSame($backdated, filemtime($f->getPathname()));
        }
        $this->assertCount(2, File::allFiles($this->authoring));
        $this->assertDatabaseCount('installed_module_files', 2);
    }

    #[Test]
    public function a_changed_schema_gets_a_new_digest_path_and_the_old_one_stays(): void
    {
        $v1 = $this->write('form-schema.json', self::schemaJson(1));
        $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [$this->file('form-schema', 'form-schema.json')])])]);
        $old = "{$this->authoring}/".substr(hash('sha256', $v1), 0, 16).'/form-schema.json';

        $v2 = $this->write('form-schema.json', self::schemaJson(2));
        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [$this->file('form-schema', 'form-schema.json')])])]);

        $this->assertSame(0, $exit, $output);
        $this->assertSame($v1, file_get_contents($old));
        $row = InstalledModuleFile::sole();
        $this->assertSame(substr(hash('sha256', $v2), 0, 16).'/form-schema.json', $row->stored_path);
        $this->assertSame(2, InstalledModule::first()->config_version);
    }

    // ---------------------------------------------------------------- trust-on-first-install layout

    #[Test]
    public function trust_on_first_install_learns_the_layout_from_explicit_flags(): void
    {
        $pkg = $this->package();

        [$exit, $output] = $this->install(self::TRUST_FLAGS, $pkg);

        $this->assertSame(0, $exit, $output);
        $module = InstalledModule::sole();
        $this->assertSame('widgets/w.js', $module->path);
        $this->assertSame('dist/w.js', $module->source);
        $this->assertSame(1, $module->config_version);
        $this->assertSame(['acme-hotspot-picker'], $module->custom_field_tags);
        $this->assertEqualsCanonicalizing(
            ['element-manifest ', 'form-schema ', 'catalog en', 'catalog fr', 'migrations '],
            $module->files->map(fn (InstalledModuleFile $f) => "{$f->role->value} {$f->locale}")->all(),
        );
        $this->assertSame(6, substr_count($output, '| recorded |'));
        $this->assertStringContainsString('RECORDED, not CHECKED', $output);
    }

    #[Test]
    public function file_flags_together_with_a_manifest_are_refused(): void
    {
        $this->write('form-schema.json', self::schemaJson(1));

        [$exit, $output] = $this->install([
            '--manifest' => $this->manifest([$this->module('widgets/w.js', null)]),
            '--schema' => 'form-schema.json',
        ]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('--manifest', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function file_flags_with_two_modules_and_no_module_flag_are_refused(): void
    {
        $this->write('x.js', 'export const x = 1;');
        $this->write('form-schema.json', self::schemaJson(1));

        [$exit, $output] = $this->install(['--trust-on-first-install' => true, '--schema' => 'form-schema.json']);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('--module', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function an_authoring_directory_with_no_catalogs_is_refused(): void
    {
        File::ensureDirectoryExists("{$this->source}/authoring");

        [$exit, $output] = $this->install(['--trust-on-first-install' => true, '--module' => 'w.js', '--i18n' => 'authoring']);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('i18n', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function the_export_round_trips_a_verified_reinstall_of_every_file(): void
    {
        $pkg = $this->package();
        $this->assertSame(0, $this->install(self::TRUST_FLAGS, $pkg)[0]);

        [$exit, $exported] = $this->export(['widgets/w.js']);
        $this->assertSame(0, $exit);
        $manifest = json_decode($exported, true, flags: JSON_THROW_ON_ERROR);

        $entry = $manifest['modules'][0];
        $this->assertSame(['path', 'source', 'integrity', 'title', 'files'], array_keys($entry));
        $this->assertSame('dist/w.js', $entry['source']);
        $this->assertSame(
            [
                ['element-manifest', null, 'dist/custom-elements.json'],
                ['form-schema', null, 'form-schema.json'],
                ['catalog', 'en', 'authoring/en.json'],
                ['catalog', 'fr', 'authoring/fr.json'],
                ['migrations', null, 'migrations.js'],
            ],
            array_map(fn (array $f) => [$f['role'], $f['locale'] ?? null, $f['path']], $entry['files']),
        );
        $this->assertSame(['role', 'locale', 'path', 'integrity'], array_keys($entry['files'][2]));
        $this->assertSame(['role', 'path', 'integrity'], array_keys($entry['files'][0]));

        file_put_contents("{$this->base}/exported.json", $exported);
        [$exit, $output] = $this->install(['--manifest' => "{$this->base}/exported.json"], $pkg);

        $this->assertSame(0, $exit, $output);
        $this->assertSame(6, substr_count($output, '| verified |'));
        $this->assertStringNotContainsString('recorded', $output);

        // The invariant: every recorded file's stored bytes hash to its recorded integrity.
        $files = InstalledModuleFile::all();
        $this->assertCount(5, $files);
        foreach ($files as $f) {
            $this->assertTrue($f->integrity->matchesFile("{$this->authoring}/{$f->stored_path}"), $f->stored_path);
        }
    }

    // ---------------------------------------------------------------- Task 2 helpers

    protected const TRUST_FLAGS = [
        '--trust-on-first-install' => true,
        '--module' => 'dist/w.js',
        '--elements' => 'dist/custom-elements.json',
        '--schema' => 'form-schema.json',
        '--i18n' => 'authoring',
        '--migrations' => 'migrations.js',
    ];

    /** A package-root layout like a sample widget's, in `<base>/pkg`: returns its path. */
    protected function package(): string
    {
        $pkg = "{$this->base}/pkg";
        $this->write('dist/w.js', self::MODULE, $pkg);
        $this->write('dist/custom-elements.json', self::elementManifest(['acme-hotspot-picker']), $pkg);
        $this->write('form-schema.json', self::schemaJson(1), $pkg);
        $this->write('authoring/en.json', '{"a.label":"A"}', $pkg);
        $this->write('authoring/fr.json', '{"a.label":"A (fr)"}', $pkg);
        $this->write('migrations.js', 'export const migrations = [];', $pkg);

        return $pkg;
    }

    /**
     * A Custom Elements Manifest with the widget's own class declared as a custom element (a
     * `tagName`, but no definition export) and, in a second module, one
     * `custom-element-definition` export per name in $definitions.
     *
     * @param  list<string>  $definitions
     */
    protected static function elementManifest(array $definitions = []): string
    {
        return json_encode([
            'schemaVersion' => '1.0.0',
            'modules' => [
                [
                    'kind' => 'javascript-module',
                    'path' => 'src/w.js',
                    'declarations' => [['kind' => 'class', 'name' => 'W', 'customElement' => true, 'tagName' => 'acme-w']],
                    'exports' => [['kind' => 'js', 'name' => 'W', 'declaration' => ['name' => 'W', 'module' => 'src/w.js']]],
                ],
                [
                    'kind' => 'javascript-module',
                    'path' => 'src/fields.js',
                    'declarations' => [['kind' => 'class', 'name' => 'Picker', 'customElement' => true]],
                    'exports' => [
                        ['kind' => 'js', 'name' => 'Picker', 'declaration' => ['name' => 'Picker', 'module' => 'src/fields.js']],
                        ...array_map(fn (string $name) => [
                            'kind' => 'custom-element-definition',
                            'name' => $name,
                            'declaration' => ['name' => 'Picker', 'module' => 'src/fields.js'],
                        ], $definitions),
                    ],
                ],
            ],
        ], JSON_UNESCAPED_SLASHES);
    }
}
