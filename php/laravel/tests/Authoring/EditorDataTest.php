<?php

namespace Tests\Authoring;

use Illuminate\Routing\RouteCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Route;
use InvalidArgumentException;
use LogicException;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\PackageTestCase;
use WebNubs\Laravel\Authoring\DocumentCheck;
use WebNubs\Laravel\Authoring\EditorData;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Page\HostThemes;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/** Everything an app's editor page hands `<WebNubsEditor>`, as one array. */
final class EditorDataTest extends PackageTestCase
{
    use InstallsWidgets;

    protected function defineEnvironment($app): void
    {
        parent::defineEnvironment($app);
        $app['config']->set('app.key', 'base64:'.base64_encode(str_repeat('k', 32)));
        $app['config']->set('webnubs.authoring.routes', true);
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->installWidgets();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    /** The data as the page gets it: through JSON, objects kept as objects. */
    private function data(string|object|null $document, mixed ...$options): object
    {
        $data = $this->app->make(EditorData::class)->for($document, ...$options);
        $this->assertSame(['content', 'widgetTypes', 'widgets', 'preview', 'locale'], array_keys($data));

        return json_decode(json_encode($data, JSON_THROW_ON_ERROR), false, flags: JSON_THROW_ON_ERROR);
    }

    private function urlOf(InstalledModule $module): string
    {
        return $this->app->make(ModuleReferences::class)->for($module)['url'];
    }

    // New content ---------------------------------------------------------------------------

    #[Test]
    public function new_content_is_an_empty_document_with_every_widget_that_has_an_editor(): void
    {
        foreach ([null, ''] as $nothing) {
            $data = $this->data($nothing);

            $this->assertSame('{"widgets":[]}', json_encode($data->content));
            $this->assertEquals([
                (object) ['module' => $this->urlOf($this->question), 'name' => 'Title of @acme/question', 'package' => '@acme/question', 'container' => false],
                (object) ['module' => $this->urlOf($this->steps), 'name' => 'Title of @acme/steps', 'package' => '@acme/steps', 'container' => true],
            ], $data->widgetTypes);
            $this->assertSame(array_column($data->widgetTypes, 'module'), array_keys(get_object_vars($data->widgets)));
            $this->assertSame('en', $data->locale);
            $this->assertSame('preview', $data->preview->contentInstanceId);
        }
    }

    #[Test]
    public function a_widget_whose_form_schema_is_not_on_record_is_not_offered(): void
    {
        $this->question->files()->delete();

        $data = $this->data(null);

        $this->assertSame(['@acme/steps'], array_column($data->widgetTypes, 'package'));
        $this->assertCount(1, get_object_vars($data->widgets));
    }

    #[Test]
    public function types_are_listed_by_name_whatever_its_case(): void
    {
        $this->steps->forceFill(['title' => 'a stepper'])->save();
        $this->question->forceFill(['title' => 'Question'])->save();

        $this->assertSame(['a stepper', 'Question'], array_column($this->data(null)->widgetTypes, 'name'));
    }

    #[Test]
    public function with_nothing_installed_the_lists_are_empty_and_widgets_is_still_an_object(): void
    {
        InstalledModule::query()->delete();

        $data = $this->data(null);

        $this->assertSame([], $data->widgetTypes);
        $this->assertEquals(new stdClass, $data->widgets);
    }

    #[Test]
    public function a_widget_is_what_the_editors_load_widget_answers(): void
    {
        $this->write('en.json', '{"q.name":"Ask"}');
        $this->write('migrations.js', 'export const migrations = [];');
        $this->question = $this->installQuestion('export const question = 9;', 1, ['x-grout' => ['name' => 'q.name']], ['catalogs' => ['en' => 'en.json'], 'migrations' => 'migrations.js']);

        $widget = $this->data(null)->widgets->{$this->urlOf($this->question)};

        $this->assertEquals((object) [
            'path' => $this->question->path,
            'configVersion' => 1,
            'customFieldTags' => [],
            'reference' => (object) $this->app->make(ModuleReferences::class)->for($this->question),
            'name' => 'Ask',
        ], $widget->module);
        $this->assertStringContainsString('/webnubs/authoring/'.$this->question->id.'/form-schema/-/', $widget->files->formSchema);
        $this->assertStringContainsString('/catalog/en/', $widget->files->catalog);
        $this->assertStringContainsString('/migrations/-/', $widget->files->migrations);
        $this->assertNull($widget->files->authoring);
        $this->assertNull($widget->tokens, 'it declares no theme values');
        $this->assertArrayHasKey('stem', $this->get($widget->files->formSchema)->assertOk()->json('properties'));
    }

    // Stored content ------------------------------------------------------------------------

    /** Review Focus 1: written at one address, opened at another. The hash names the widget. */
    #[Test]
    public function content_saved_at_another_address_still_finds_its_widgets(): void
    {
        $entry = $this->ask();
        $entry['module']['url'] = 'http://localhost:8000/storage/grout/widgets/old/question.js';

        $data = $this->data(self::document([$entry]));

        // The entry is given the address the widget has now, which is the one the preview may load from.
        $module = $data->content->widgets[0]->module;
        $this->assertSame($this->urlOf($this->question), $module->url);
        $this->assertSame($entry['module']['integrity'], $module->integrity);
        $this->assertStringStartsWith(array_values((array) $data->preview->origins)[0], $module->url);
        $this->assertObjectHasProperty($module->url, $data->widgets);
        $this->assertCount(2, (array) $data->widgets);
    }

    #[Test]
    public function an_older_version_the_content_uses_loads_and_previews_and_is_not_offered(): void
    {
        $old = $this->question;
        $entry = $this->ask();
        $this->question = $this->installQuestion('export const question = 2;', 2);

        $data = $this->data(self::document([$entry]));

        $this->assertSame(1, $data->widgets->{$this->urlOf($old)}->module->configVersion);
        $this->assertSame($entry['module'], (array) $data->widgets->{$this->urlOf($old)}->module->reference);
        $this->assertObjectHasProperty((string) $old->integrity, $data->preview->manifest);
        $this->assertNotContains($this->urlOf($old), array_column($data->widgetTypes, 'module'));
        $this->assertObjectNotHasProperty((string) $old->integrity, $this->data(null)->preview->manifest);
    }

    #[Test]
    public function a_module_stored_as_a_path_is_pinned_and_one_not_installed_is_left_and_the_rest_still_previews(): void
    {
        $old = $this->ask('old');
        $oldIntegrity = (string) $this->question->integrity;
        $this->question = $this->installQuestion('export const question = 2;', 2);

        $data = $this->data(self::document([
            ['module' => $this->question->path] + $this->ask('path'),
            ['module' => 'widgets/gone.js'] + $this->ask('gone'),
            $old,
        ]));

        $this->assertEquals((object) $this->app->make(ModuleReferences::class)->for($this->question), $data->content->widgets[0]->module);
        $this->assertSame('widgets/gone.js', $data->content->widgets[1]->module);
        $this->assertObjectNotHasProperty('widgets/gone.js', $data->widgets);
        $this->assertObjectHasProperty($oldIntegrity, $data->preview->manifest);
    }

    #[Test]
    public function an_excepted_widget_is_left_out_unless_the_content_uses_it(): void
    {
        $url = $this->urlOf($this->question);
        $digest = (string) $this->question->integrity;

        $data = $this->data(null, except: ['@acme/question']);
        $this->assertSame(['@acme/steps'], array_column($data->widgetTypes, 'package'));
        $this->assertObjectNotHasProperty($url, $data->widgets);
        $this->assertObjectNotHasProperty($digest, $data->preview->manifest);

        $data = $this->data(self::document([$this->ask()]), except: ['@acme/question']);
        $this->assertSame(['@acme/steps'], array_column($data->widgetTypes, 'package'));
        $this->assertObjectHasProperty($url, $data->widgets);
        $this->assertObjectHasProperty($digest, $data->preview->manifest);
    }

    #[Test]
    public function a_whole_stored_envelope_is_accepted_and_only_the_document_comes_out(): void
    {
        $json = self::document([$this->entry($this->question, 'q', new stdClass)], ['schemaVersion' => 1, 'contentInstanceId' => 'x', 'metadata' => new stdClass]);

        foreach ([$json, json_decode($json)] as $document) {
            $data = $this->data($document, id: 'lesson-4');
            $this->assertSame(['widgets', 'metadata'], array_keys(get_object_vars($data->content)));
            $this->assertEquals(new stdClass, $data->content->widgets[0]->config);
            $this->assertEquals(new stdClass, $data->content->metadata);
            $this->assertSame('lesson-4', $data->preview->contentInstanceId);
        }
    }

    #[Test]
    public function opening_a_document_does_not_change_the_apps_own_copy(): void
    {
        $document = json_decode(self::document([['module' => $this->question->path] + $this->ask()]));

        $this->data($document);

        $this->assertSame($this->question->path, $document->widgets[0]->module);
    }

    #[Test]
    public function text_that_is_not_a_document_is_refused_by_name(): void
    {
        foreach (['{nope', '[]', '{"widgets":{}}'] as $text) {
            try {
                $this->data($text);
                $this->fail($text);
            } catch (InvalidArgumentException $e) {
                $this->assertStringContainsString('widgets', $e->getMessage());
            }
        }
    }

    #[Test]
    public function what_the_page_opens_the_check_accepts_back(): void
    {
        $data = $this->data(self::document([$this->ask()]));

        $this->assertTrue($this->app->make(DocumentCheck::class)->check(json_encode($data->content))->ok());
    }

    // Themes and languages ------------------------------------------------------------------

    #[Test]
    public function a_widgets_theme_section_starts_from_the_apps_theme(): void
    {
        $this->question->forceFill(['tokens' => [['name' => '--wn-accent', 'syntax' => 'color', 'default' => null]]])->save();
        $theme = $this->data(null)->widgets->{$this->urlOf($this->question)}->tokens;
        $this->assertEquals((object) [
            'declarations' => [(object) ['name' => '--wn-accent', 'syntax' => 'color', 'default' => null]],
            'values' => new stdClass, 'host' => new stdClass, 'authorTheming' => true, 'group' => false,
        ], $theme);

        $this->app->instance(HostThemes::class, new class implements HostThemes
        {
            public function for(Collection $installed): object
            {
                return (object) $installed->mapWithKeys(fn (InstalledModule $m) => [(string) $m->integrity => ['values' => (object) ['--wn-accent' => '#a00'], 'authorTheming' => false]])->all();
            }
        });
        $data = $this->data(null);
        $theme = $data->widgets->{$this->urlOf($this->question)}->tokens;
        $this->assertEquals((object) ['--wn-accent' => '#a00'], $theme->host);
        $this->assertFalse($theme->authorTheming);
        $this->assertEquals((object) ['--wn-accent' => '#a00'], $data->preview->tokens->{(string) $this->question->integrity}->values);
    }

    /** Review Focus 5. */
    #[Test]
    public function a_language_the_widget_has_no_catalog_for_still_opens(): void
    {
        $this->write('en.json', '{"q.name":"Ask"}');
        $this->question = $this->installQuestion('export const question = 9;', 1, ['x-grout' => ['name' => 'q.name']], ['catalogs' => ['en' => 'en.json']]);

        $data = $this->data(null, locale: 'fr');

        $this->assertSame('fr', $data->locale);
        $this->assertNull($data->widgets->{$this->urlOf($this->question)}->files->catalog);
        $this->assertContains('Title of @acme/question', array_column($data->widgetTypes, 'name'));

        $this->app->setLocale('fr');
        $this->assertSame('fr', $this->data(null)->locale);
    }

    /** Laravel writes a regional locale `pt_BR`; widgets, browsers and `lang` attributes write `pt-BR`. */
    #[Test]
    public function a_regional_locale_finds_its_catalog_however_the_app_writes_it(): void
    {
        $this->write('pt.json', '{"q.name":"Pergunta"}');
        $this->question = $this->installQuestion('export const question = 9;', 1, ['x-grout' => ['name' => 'q.name']], ['catalogs' => ['pt-BR' => 'pt.json']]);
        $this->app->setLocale('pt_BR');

        foreach ([$this->data(null), $this->data(null, locale: 'pt_BR'), $this->data(null, locale: 'pt-BR')] as $data) {
            $this->assertSame('pt-BR', $data->locale);
            $this->assertContains('Pergunta', array_column($data->widgetTypes, 'name'));
            $this->assertStringContainsString('/catalog/pt-BR/', $data->widgets->{$this->urlOf($this->question)}->files->catalog);
        }
    }

    #[Test]
    public function with_the_authoring_route_off_the_error_names_the_setting(): void
    {
        Route::setRoutes(new RouteCollection);

        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('webnubs.authoring.routes');
        $this->data(null);
    }
}
