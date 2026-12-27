<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Database\Seeders\AudioDemoSeeder;
use Database\Seeders\ImageHotspotsDemoSeeder;
use Database\Seeders\MixedFrameworksDemoSeeder;
use Database\Seeders\NestedDemoSeeder;
use Database\Seeders\TrueFalseDemoSeeder;
use Database\Seeders\TrueFalseSolidDemoSeeder;
use Database\Seeders\VideoDemoSeeder;
use Database\Seeders\VideoFileDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Process;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * Every seeded widget config satisfies its widget's own `form-schema.json`, at a matching
 * `configVersion`.
 *
 * WHICH VALIDATOR, AND WHY. `@webnubs/content-validate`, run by `node` by path from the
 * workspace (`config('grout.workspace')`). It wraps `@cfworker/json-schema` 4.1.1 and is the
 * workspace's own render-time verdict, the one FORM-026 requires the studio and the viewer to
 * share, so a config passing here passes where it is actually judged. It fixes the dialect to
 * 2020-12 and reports every error rather than the first. It ignores the schemas' `x-grout`
 * annotations and their top-level `configVersion`, which Ajv's strict mode would reject
 * without configuration that belongs to the install gate, not to a seed check.
 *
 * PHPUnit drives it because the configs live in a PHP seeder and `php artisan test` is this
 * host's Done gate. No Composer dependency is added: neither opis/json-schema nor
 * justinrainbow/json-schema is in `vendor/`, and `node` is already a prerequisite of this
 * host (`grout:studio`). As in StateFramingPinTest, the test never skips.
 *
 * THE ONE EXEMPTION. `widgets/webnubs-estimate.js` ships no form schema. That is legitimate:
 * FORM-001 obliges one only of a widget distribution that offers an editor, and the nub
 * offers none. The exemption is pinned to exactly that path.
 *
 * Every other module is `widgets/webnubs-widget-<name>.js`, checked against the workspace's
 * `widgets/<name>/form-schema.json`, whether the widget was written by hand or generated from
 * the nub kit. webnubs-estimate predates the kit, lives under this app's own `nubs/`, and stays
 * exempt.
 */
class SeededConfigSchemaTest extends TestCase
{
    use RefreshDatabase;

    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR;

    /** @var array<string, string> exempt logical path => reason */
    private const EXEMPT = [
        'widgets/webnubs-estimate.js' => 'ships no form schema; FORM-001 obliges one only of a distribution that offers an editor',
    ];

    private const SAMPLE_WIDGETS = ['audio', 'container', 'fill-blanks', 'flashcard', 'image-hotspots', 'mcq', 'ordering', 'rating', 'short-answer', 'true-false', 'true-false-solid', 'video'];

    private const SCRIPT = <<<'JS'
        import { readFileSync } from 'node:fs';
        import { pathToFileURL } from 'node:url';
        const { validate } = await import(pathToFileURL(process.argv[1]).href);
        const items = JSON.parse(process.argv[2]);
        process.stdout.write(JSON.stringify(items.map((item) => {
          const schema = JSON.parse(readFileSync(item.schemaPath, 'utf8'));
          const metadata = typeof item.metadata === 'string' ? JSON.parse(item.metadata) : undefined;
          const verdict = validate(JSON.parse(item.config), schema, { metadata });
          return {
            content: item.content,
            widgetId: item.widgetId,
            schemaConfigVersion: schema.configVersion,
            valid: verdict.valid,
            errors: verdict.errors.map((e) => ({ instancePath: e.instancePath, keyword: e.keyword, message: e.message })),
          };
        })));
        JS;

    #[Test]
    public function every_seeded_config_satisfies_its_widgets_form_schema(): void
    {
        $this->seed(DemoContentSeeder::class);
        $this->seed(TrueFalseDemoSeeder::class);
        $this->seed(TrueFalseSolidDemoSeeder::class);
        $this->seed(MixedFrameworksDemoSeeder::class);
        $this->seed(VideoDemoSeeder::class);
        $this->seed(NestedDemoSeeder::class);
        $this->seed(ImageHotspotsDemoSeeder::class);
        $this->seed(AudioDemoSeeder::class);
        $this->seed(VideoFileDemoSeeder::class);
        $workspace = rtrim((string) config('grout.workspace'), '/');

        $items = [];
        $covered = [];
        $exempted = [];

        foreach (ContentInstance::orderBy('id')->get() as $content) {
            $raw = json_decode($content->getRawOriginal('widgets'), false, 512, JSON_THROW_ON_ERROR);

            foreach ($raw as $entry) {
                if (array_key_exists($entry->module, self::EXEMPT)) {
                    $exempted[$entry->module] = true;

                    continue;
                }

                $this->assertSame(
                    1,
                    preg_match('#^widgets/webnubs-widget-([a-z][a-z-]*)\.js$#D', $entry->module, $m),
                    "{$content->public_id}/{$entry->widgetId}: module \"{$entry->module}\" maps to no sample widget's form schema and is not exempt",
                );
                $covered[$m[1]] = true;

                $items[] = [
                    'content' => $content->public_id,
                    'widgetId' => $entry->widgetId,
                    'schemaPath' => "{$workspace}/widgets/{$m[1]}/form-schema.json",
                    'config' => json_encode($entry->config, self::FLAGS),
                    // The envelope's metadata: an asset reference is checked against its
                    // attribution records (FORM-025), so the check needs them.
                    'metadata' => $content->getRawOriginal('metadata'),
                    'configVersion' => $entry->configVersion,
                    'expectInvalid' => false,
                ];
            }
        }

        // Negative controls: the check is not vacuous. A PHP [] for the container's config is a
        // JSON array, and a short answer with no prompt misses a required property.
        $items[] = [
            'content' => 'negative-control', 'widgetId' => 'container-as-array',
            'schemaPath' => "{$workspace}/widgets/container/form-schema.json",
            'config' => '[]', 'configVersion' => 1, 'expectInvalid' => true,
        ];
        $items[] = [
            'content' => 'negative-control', 'widgetId' => 'short-answer-without-prompt',
            'schemaPath' => "{$workspace}/widgets/short-answer/form-schema.json",
            'config' => '{}', 'configVersion' => 1, 'expectInvalid' => true,
        ];
        // An image with no attribution record is refused: the metadata really is consulted.
        $items[] = [
            'content' => 'negative-control', 'widgetId' => 'image-hotspots-unattributed-image',
            'schemaPath' => "{$workspace}/widgets/image-hotspots/form-schema.json",
            'config' => '{"image":{"src":"https://example.org/a.png","alt":"A"},"look":"targets","regions":[{"title":"T","placement":{"x":1,"y":1,"width":1,"height":1,"rounding":0}}]}',
            'metadata' => '{"assets":[]}', 'configVersion' => 1, 'expectInvalid' => true,
        ];
        // And a kit-built widget's required statement is refused empty (F-49's minLength: 1).
        $items[] = [
            'content' => 'negative-control', 'widgetId' => 'true-false-empty-statement',
            'schemaPath' => "{$workspace}/widgets/true-false/form-schema.json",
            'config' => '{"statement":"","answer":"true"}', 'configVersion' => 2, 'expectInvalid' => true,
        ];

        foreach ($items as $item) {
            $this->assertFileExists($item['schemaPath']);
        }

        $validator = "{$workspace}/packages/content-validate/src/index.js";
        $result = Process::run(['node', '--input-type=module', '-e', self::SCRIPT, $validator, json_encode($items, self::FLAGS)]);

        $this->assertSame(0, $result->exitCode(),
            "node could not run {$validator}. Run `pnpm install` in the workspace ({$workspace}) so @cfworker/json-schema resolves. "
            ."node is already a prerequisite of this host, so this is a failure, not a skip.\n".$result->errorOutput());

        $verdicts = json_decode($result->output(), true, flags: JSON_THROW_ON_ERROR);
        $this->assertCount(count($items), $verdicts);

        foreach ($items as $i => $item) {
            $verdict = $verdicts[$i];
            $label = "{$item['content']}/{$item['widgetId']}";

            if ($item['expectInvalid']) {
                $this->assertFalse($verdict['valid'], "{$label} is a negative control and must be reported invalid");
                $this->assertNotEmpty($verdict['errors'], $label);

                continue;
            }

            $this->assertTrue($verdict['valid'], "{$label} violates its form schema: ".json_encode($verdict['errors'], self::FLAGS));
            $this->assertSame([], $verdict['errors'], $label);
            $this->assertSame($verdict['schemaConfigVersion'], $item['configVersion'], "{$label}: configVersion differs from its form schema's");
        }

        ksort($covered);
        $this->assertSame(self::SAMPLE_WIDGETS, array_keys($covered), 'every sample widget directory is covered by a seeded config');
        $this->assertSame(array_keys(self::EXEMPT), array_keys($exempted), 'the exemption is used, and only for webnubs-estimate');
    }
}
