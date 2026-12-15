<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\InstallsSampleModules;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Content names a module by its hash: reinstalling a widget at another path, or updating it, leaves
 * what stored content renders untouched.
 */
class ModuleByHashTest extends TestCase
{
    use InstallsSampleModules;
    use RefreshDatabase;

    private const MCQ = 'widgets/webnubs-widget-mcq.js';

    private function pinnedContent(InstalledModule $module): ContentInstance
    {
        return ContentInstance::create([
            'public_id' => 'pinned-demo',
            'title' => 'Pinned',
            'schema_version' => 1,
            'widgets' => [[
                'widgetId' => 'w1',
                'module' => app(ModuleReferences::class)->for($module),
                'configVersion' => 1,
                'config' => ['stem' => 's', 'multipleAnswer' => false, 'options' => [['id' => 'a', 'label' => 'A', 'correct' => true]], 'passThreshold' => 1, 'maxAttempts' => 1, 'scorePolicy' => 'highest'],
            ]],
        ]);
    }

    /** @return array<string, mixed> */
    private function boot(TestResponse $response): array
    {
        preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $response->getContent(), $m);

        return json_decode($m[1] ?? 'null', true, flags: JSON_THROW_ON_ERROR);
    }

    #[Test]
    public function content_still_renders_after_its_module_is_reinstalled_at_another_path(): void
    {
        $module = $this->installSampleModules()[self::MCQ];
        $this->pinnedContent($module);

        $newPath = 'widgets/webnubs-widget-quiz.js';
        $module->update(['path' => $newPath, 'served_path' => Installer::servedPath($newPath, hash('sha256', 'fixture:'.self::MCQ))]);

        $boot = $this->boot($this->get('/content/pinned-demo')->assertOk());

        $this->assertSame('./'.$module->fresh()->served_path, $boot['content']['widgets'][0]['module']['path']);
    }

    #[Test]
    public function content_keeps_rendering_its_old_bytes_after_an_update(): void
    {
        $old = $this->installSampleModules()[self::MCQ];
        $this->pinnedContent($old);

        $hex = hash('sha256', 'updated bytes');
        $old->update(['is_current' => false]);
        $new = InstalledModule::create([
            'path' => self::MCQ, 'name' => $old->name, 'disk' => 'public', 'externals' => [],
            'served_path' => Installer::servedPath(self::MCQ, $hex), 'integrity' => 'sha256-'.$hex,
            'title' => $old->title, 'config_version' => 1,
        ]);

        $boot = $this->boot($this->get('/content/pinned-demo')->assertOk());

        $module = $boot['content']['widgets'][0]['module'];
        $this->assertSame('./'.$old->served_path, $module['path']);
        $this->assertNotSame('./'.$new->served_path, $module['path']);
        $this->assertSame((string) $old->integrity, $module['integrity']);
    }
}
