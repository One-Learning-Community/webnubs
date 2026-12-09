<?php

namespace Tests\Feature\Grout;

use App\Grout\Installer\FormSchemaGate;
use App\Models\InstalledModule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\InstallsDistributions;
use Tests\TestCase;

/**
 * The form schema install gate, through `grout:install` with REAL node and the workspace's own
 * `@webnubs/form-schema`: FORM-004, FORM-005, FORM-019, FORM-020 and FORM-041, each refusal naming
 * the file, the rule and the JSON pointer, with nothing installed. Never skipped: node is a
 * prerequisite of this host, as in SeededConfigSchemaTest.
 *
 * And fail-closed: a gate that cannot run is a refusal, never an install. A module-only install
 * never runs it at all.
 */
class FormSchemaGateTest extends TestCase
{
    use InstallsDistributions;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
        $this->write('w.js', 'export const w = 1;');
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    /** @return array<string, array{string, list<string>}> schema bytes => refusal substrings */
    public static function refusedSchemas(): array
    {
        $doc = fn (array $members) => json_encode(['configVersion' => 1, 'type' => 'object', ...$members], JSON_UNESCAPED_SLASHES);

        return [
            'pattern nested under properties, items, $defs and patternProperties' => [
                $doc(['properties' => ['a' => ['type' => 'array', 'items' => ['$defs' => ['d' => [
                    'patternProperties' => ['^x' => ['type' => 'string', 'pattern' => '^a+$']],
                ]]]]]]),
                [
                    'FORM-041 at /properties/a/items/$defs/d/patternProperties:',
                    'FORM-041 at /properties/a/items/$defs/d/patternProperties/^x/pattern:',
                ],
            ],
            'pattern at the root' => [$doc(['pattern' => 'x']), ['FORM-041 at /pattern:']],
            '$dynamicRef' => [$doc(['$dynamicRef' => '#x']), ['FORM-019 at /$dynamicRef:']],
            '$dynamicAnchor nested' => [
                $doc(['properties' => ['a' => ['type' => 'string', '$dynamicAnchor' => 'x']]]),
                ['FORM-019 at /properties/a/$dynamicAnchor:'],
            ],
            'a format outside section 8.1' => [
                $doc(['properties' => ['a' => ['type' => 'string', 'format' => 'asset-ref']]]),
                ['FORM-020 at /properties/a/format:'],
            ],
            'not a valid 2020-12 schema' => [$doc(['type' => 5]), ['FORM-005 at (document root):']],
            'bytes that are not JSON' => ['{"configVersion": 1,', ['FORM-005 at (document root): not valid JSON']],
            'bytes that are not UTF-8' => ["{\"configVersion\":1,\"title\":\"\xff\"}", ['FORM-005 at (document root): not valid JSON']],
            'a document that is not an object' => ['[1]', ['FORM-005 at (document root):']],
            'no configVersion' => [json_encode(['type' => 'object']), ['FORM-004 at (document root):']],
            'configVersion "1"' => [json_encode(['configVersion' => '1', 'type' => 'object']), ['FORM-004 at /configVersion:']],
            'configVersion 1.5' => ['{"configVersion":1.5,"type":"object"}', ['FORM-004 at /configVersion:']],
            'configVersion 0' => [json_encode(['configVersion' => 0, 'type' => 'object']), ['FORM-004 at /configVersion:']],
        ];
    }

    #[Test]
    #[DataProvider('refusedSchemas')]
    public function a_schema_breaking_an_install_rule_is_refused_naming_the_file_rule_and_pointer(string $schema, array $expected): void
    {
        $this->write('form-schema.json', $schema);

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json'),
        ])])]);

        $this->assertNotSame(0, $exit, $output);
        foreach ($expected as $needle) {
            $this->assertStringContainsString("form-schema.json of widgets/w.js: {$needle}", $output);
        }
        $this->assertStringNotContainsString('must NOT be valid', $output, 'the walk already names the dynamic keyword');
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_format_inside_section_8_1_passes_and_its_config_version_is_recorded(): void
    {
        $this->write('form-schema.json', self::schemaJson(4, ['properties' => ['a' => [
            'type' => 'string', 'format' => 'email', 'x-grout' => ['label' => 'a.label', 'field' => 'string'],
        ]]]));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json'),
        ])])]);

        $this->assertSame(0, $exit, $output);
        $this->assertSame(4, InstalledModule::sole()->config_version);
        $this->assertStringContainsString('configVersion 4', $output);
    }

    #[Test]
    public function two_bad_schemas_are_each_named_on_their_own_lines(): void
    {
        $this->write('b.js', 'export const b = 1;');
        $this->write('form-schema.json', json_encode(['configVersion' => 1, 'type' => 'object', 'pattern' => 'x']));
        $this->write('b/form-schema.json', json_encode(['type' => 'object']));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([
            $this->module('widgets/w.js', null, [$this->file('form-schema', 'form-schema.json')]),
            $this->module('widgets/b.js', null, [$this->file('form-schema', 'b/form-schema.json')]),
        ])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('refused 2 of 2', $output);
        $this->assertStringContainsString('form-schema.json of widgets/w.js: FORM-041 at /pattern:', $output);
        $this->assertStringContainsString('b/form-schema.json of widgets/b.js: FORM-004 at (document root):', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function one_bad_schema_of_two_installs_neither(): void
    {
        $this->write('b.js', 'export const b = 1;');
        $this->write('form-schema.json', self::schemaJson(1));
        $this->write('b/form-schema.json', json_encode(['configVersion' => 1, 'type' => 'object', '$dynamicRef' => '#x']));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([
            $this->module('widgets/w.js', null, [$this->file('form-schema', 'form-schema.json')]),
            $this->module('widgets/b.js', null, [$this->file('form-schema', 'b/form-schema.json')]),
        ])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('refused 1 of 2', $output);
        $this->assertStringContainsString('b/form-schema.json of widgets/b.js: FORM-019 at /$dynamicRef:', $output);
        $this->assertStringNotContainsString('form-schema.json of widgets/w.js:', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_gate_that_cannot_find_its_verifier_refuses_and_installs_nothing(): void
    {
        $empty = "{$this->base}/empty-workspace";
        File::ensureDirectoryExists($empty);
        config(['grout.workspace' => $empty]);
        $this->write('form-schema.json', self::schemaJson(1));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('could not run', $output);
        $this->assertStringContainsString('pnpm install', $output);
        $this->assertNothingInstalled();
    }

    /** @return array<string, array{string}> a stand-in gate script => why it is not a verdict */
    public static function brokenGateScripts(): array
    {
        return [
            'a non-zero exit' => ['process.stderr.write("boom\n"); process.exitCode = 3;'],
            'output that is not JSON' => ['process.stdout.write("not json");'],
            'the wrong number of verdicts' => ['process.stdout.write("[]");'],
            'ok without an integer configVersion' => [
                'process.stdout.write(JSON.stringify([{label: "0", ok: true, configVersion: "1", problems: []}]));',
            ],
            'ok false without problems' => [
                'process.stdout.write(JSON.stringify([{label: "0", ok: false, configVersion: null, problems: []}]));',
            ],
        ];
    }

    #[Test]
    #[DataProvider('brokenGateScripts')]
    public function a_gate_whose_run_is_not_a_verdict_refuses_and_installs_nothing(string $script): void
    {
        $this->bindGateScript("for await (const _ of process.stdin);\n{$script}\n");
        $this->write('form-schema.json', self::schemaJson(1));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('could not run', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_gate_that_times_out_refuses_and_installs_nothing(): void
    {
        $this->bindGateScript('setTimeout(() => {}, 10000);', timeoutSeconds: 1);
        $this->write('form-schema.json', self::schemaJson(1));

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null, [
            $this->file('form-schema', 'form-schema.json'),
        ])])]);

        $this->assertNotSame(0, $exit);
        $this->assertStringContainsString('could not run', $output);
        $this->assertStringContainsString('did not finish', $output);
        $this->assertNothingInstalled();
    }

    #[Test]
    public function a_module_only_install_never_needs_node(): void
    {
        $empty = "{$this->base}/empty-workspace";
        File::ensureDirectoryExists($empty);
        config(['grout.workspace' => $empty]);

        [$exit, $output] = $this->install(['--manifest' => $this->manifest([$this->module('widgets/w.js', null)])]);

        $this->assertSame(0, $exit, $output);
        $this->assertNull(InstalledModule::sole()->config_version);
    }

    /** Swap the gate's script for $js, run against the real workspace's verifier path. */
    private function bindGateScript(string $js, int $timeoutSeconds = 60): void
    {
        $script = "{$this->base}/stand-in-gate.mjs";
        file_put_contents($script, $js);
        $this->app->bind(FormSchemaGate::class, fn () => new FormSchemaGate($script, (string) config('grout.workspace'), $timeoutSeconds));
    }
}
