<?php

namespace Tests\Feature\Grout\Conformance;

use App\Grout\Installer\FormSchemaGate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\Process\ExecutableFinder;
use Tests\TestCase;

/**
 * `grout:conformance:render` (D-07): the content page's own ViewerConfiguration, over a
 * transient install record whose `config_version` is the container's FormSchemaGate verdict,
 * which is how `grout:install` learns a module's installed revision. MIGRATE-035 is
 * ViewerConfiguration's comparison and ConfigVersionMismatch its refusal; the adapter compares
 * nothing. Nothing it creates survives.
 */
class RenderAdapterTest extends TestCase
{
    use RefreshDatabase;

    private const WIDGET = 'grout-case-render-widget';

    private string $base;

    protected function setUp(): void
    {
        parent::setUp();

        if ((new ExecutableFinder)->find('node') === null) {
            $this->markTestSkipped('node is not on PATH, so the form schema gate cannot run here.');
        }
        if (! is_dir(config('grout.workspace').'/node_modules')) {
            $this->markTestSkipped('The WebNubs workspace has no node_modules; run pnpm install there.');
        }

        config(['grout.conformance.enabled' => true]);
        $this->base = sys_get_temp_dir().'/grout-render-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->base);
    }

    protected function tearDown(): void
    {
        if (isset($this->base)) {
            File::deleteDirectory($this->base);
        }

        parent::tearDown();
    }

    #[Test]
    public function revisions_that_agree_render(): void
    {
        [$status, $answer] = $this->adapter(4, 4);

        $this->assertSame(0, $status);
        $this->assertEquals((object) ['outcome' => 'rendered'], $answer);
        $this->assertNothingPersisted();
    }

    #[Test]
    public function a_disagreement_in_either_direction_is_invalid_with_the_mismatchs_own_report(): void
    {
        foreach ([[3, 5], [5, 3]] as [$entry, $schema]) {
            [$status, $answer] = $this->adapter($entry, $schema);

            $this->assertSame(0, $status);
            $this->assertSame('invalid', $answer->outcome);
            $this->assertStringContainsString("Widget \"grout-case-render-widget\" is at configVersion {$entry}", $answer->report);
            $this->assertStringContainsString("at configVersion {$schema}. Under MIGRATE-035 and ENVELOPE-005", $answer->report);
        }
        $this->assertNothingPersisted();
    }

    #[Test]
    public function the_installed_revision_is_the_containers_form_schema_gate_verdict(): void
    {
        $script = "{$this->base}/stand-in-gate.mjs";
        file_put_contents($script, <<<'JS'
            const chunks = [];
            for await (const chunk of process.stdin) chunks.push(chunk);
            const items = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            process.stdout.write(JSON.stringify(items.map((item) => ({ label: item.label, ok: true, configVersion: 7, problems: [] }))));
            JS);
        $this->app->bind(FormSchemaGate::class, fn () => new FormSchemaGate($script, (string) config('grout.workspace')));

        [$status, $answer] = $this->adapter(4, 4);

        $this->assertSame(0, $status);
        $this->assertSame('invalid', $answer->outcome, 'the comparison did not read the gate\'s verdict');
        $this->assertStringContainsString('at configVersion 7', $answer->report);
        $this->assertNothingPersisted();
    }

    #[Test]
    public function a_widget_with_no_form_schema_is_not_compared(): void
    {
        $request = self::request(9, 4);
        $request['formSchemas'] = new \stdClass;

        [$status, $answer] = $this->ask($request);

        $this->assertSame(0, $status);
        $this->assertSame('rendered', $answer->outcome);
        $this->assertNothingPersisted();
    }

    #[Test]
    public function malformed_input_exits_non_zero(): void
    {
        foreach (['{nope', '7', '{"ask":"render"}', '{"ask":"other","envelope":{},"formSchemas":{}}'] as $raw) {
            $this->app->instance('grout.conformance.stdin', fn () => $raw);
            $this->assertNotSame(0, Artisan::call('grout:conformance:render'), $raw);
        }
    }

    /** @return array{0: int, 1: object} */
    private function adapter(int $entry, int $schema): array
    {
        return $this->ask(self::request($entry, $schema));
    }

    /** @return array{0: int, 1: object} */
    private function ask(array $request): array
    {
        $json = json_encode($request, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $this->app->instance('grout.conformance.stdin', fn () => $json);
        $status = Artisan::call('grout:conformance:render');

        return [$status, json_decode(Artisan::output(), false, flags: JSON_THROW_ON_ERROR)];
    }

    /** The shape of cases.js renderRequest(entryVersion, schemaVersion). */
    private static function request(int $entry, int $schema): array
    {
        return [
            'ask' => 'render',
            'envelope' => [
                'schemaVersion' => 1,
                'contentInstanceId' => 'grout-case-render-instance',
                'widgets' => [[
                    'widgetId' => self::WIDGET,
                    'configVersion' => $entry,
                    'module' => ['url' => 'https://example.invalid/render.js', 'integrity' => 'sha384-YWJjZA=='],
                    'config' => ['title' => 'Photosynthesis'],
                ]],
            ],
            'formSchemas' => [
                self::WIDGET => [
                    '$schema' => 'https://json-schema.org/draft/2020-12/schema',
                    'configVersion' => $schema,
                    'type' => 'object',
                    'required' => ['title'],
                    'properties' => ['title' => ['x-grout' => ['label' => 'grout.case.string.10.label', 'field' => 'string', 'order' => 10]]],
                ],
            ],
        ];
    }

    private function assertNothingPersisted(): void
    {
        $this->assertSame(0, DB::table('installed_modules')->count());
        $this->assertSame(0, DB::table('content_instances')->count());
    }
}
