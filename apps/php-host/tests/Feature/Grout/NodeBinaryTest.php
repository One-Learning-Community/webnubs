<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\ContentCheck;
use App\Grout\Authoring\ContentCheckFailed;
use App\Grout\Support\NodeBinary;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * Which node the author page's request-time check runs. A web server's PATH is often not a
 * shell's (Herd's PHP-FPM has no nvm), so the build commands, which run from a shell, record the
 * node that ran them, and the request path uses: GROUT_NODE, else that record, else `node` on PATH.
 */
class NodeBinaryTest extends TestCase
{
    private string $base;

    protected function setUp(): void
    {
        parent::setUp();

        $this->base = sys_get_temp_dir().'/grout-node-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->base);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->base);

        parent::tearDown();
    }

    private function executable(string $name): string
    {
        $path = "{$this->base}/{$name}";
        file_put_contents($path, "#!/bin/sh\n");
        chmod($path, 0o755);

        return $path;
    }

    private function recordOf(string $binary): string
    {
        $record = "{$this->base}/node.json";
        file_put_contents($record, json_encode(['binary' => $binary, 'version' => 'v24.0.0']));

        return $record;
    }

    #[Test]
    public function the_environment_beats_the_record(): void
    {
        $record = $this->recordOf($this->executable('recorded-node'));

        $resolved = (new NodeBinary($record, '/opt/env/node'))->resolve();

        $this->assertSame('/opt/env/node', $resolved['binary']);
        $this->assertStringContainsString('GROUT_NODE', $resolved['reason']);
    }

    #[Test]
    public function the_record_beats_path(): void
    {
        $recorded = $this->executable('recorded-node');

        $resolved = (new NodeBinary($this->recordOf($recorded), null))->resolve();

        $this->assertSame($recorded, $resolved['binary']);
        $this->assertStringContainsString('node.json', $resolved['reason']);
    }

    #[Test]
    public function a_record_that_is_missing_malformed_or_not_executable_falls_through_to_path(): void
    {
        $plain = "{$this->base}/not-executable";
        file_put_contents($plain, '');
        chmod($plain, 0o644);
        $malformed = "{$this->base}/malformed.json";
        file_put_contents($malformed, '{"binary":');

        foreach ([
            'no record' => "{$this->base}/absent.json",
            'malformed' => $malformed,
            'not executable' => $this->recordOf($plain),
            'gone' => $this->recordOf("{$this->base}/deleted-node"),
        ] as $case => $record) {
            $resolved = (new NodeBinary($record, null))->resolve();
            $this->assertSame('node', $resolved['binary'], $case);
            $this->assertStringContainsString('PATH', $resolved['reason'], $case);
        }

        $this->assertStringContainsString($plain, (new NodeBinary($this->recordOf($plain), null))->resolve()['reason'], 'names what it skipped');
    }

    #[Test]
    public function an_empty_environment_value_is_unset(): void
    {
        $recorded = $this->executable('recorded-node');

        $this->assertSame($recorded, (new NodeBinary($this->recordOf($recorded), ''))->resolve()['binary']);
    }

    #[Test]
    public function recording_writes_once_and_leaves_an_unchanged_record_untouched(): void
    {
        $record = "{$this->base}/deep/node.json";
        $nodes = new NodeBinary($record, null);
        $binary = $this->executable('node-a');

        $this->assertTrue($nodes->record($binary, 'v24.19.0'));
        $this->assertSame(['binary' => realpath($binary), 'version' => 'v24.19.0'], json_decode(file_get_contents($record), true));

        touch($record, $backdated = time() - 3600);
        $this->assertFalse($nodes->record($binary, 'v24.19.0'));
        clearstatcache();
        $this->assertSame($backdated, filemtime($record));
        $this->assertSame([], glob("{$this->base}/deep/*.tmp"));

        $this->assertTrue($nodes->record($this->executable('node-b'), 'v24.20.0'));
        $this->assertSame(realpath("{$this->base}/node-b"), json_decode(file_get_contents($record), true)['binary']);
    }

    #[Test]
    public function recording_the_node_on_path_records_its_real_absolute_path_and_version(): void
    {
        $record = "{$this->base}/node.json";

        $recorded = (new NodeBinary($record, null))->recordFromPath();

        $this->assertNotNull($recorded);
        $saved = json_decode(file_get_contents($record), true);
        $this->assertSame(['binary', 'version'], array_keys($saved));
        $this->assertStringStartsWith('/', $saved['binary']);
        $this->assertSame(realpath($saved['binary']), $saved['binary']);
        $this->assertTrue(is_executable($saved['binary']));
        $this->assertMatchesRegularExpression('/^v\d+\.\d+\.\d+/', $saved['version']);
    }

    #[Test]
    public function a_recorded_node_that_no_longer_exists_fails_closed_naming_what_was_chosen_and_why(): void
    {
        $gone = "{$this->base}/deleted-node";
        // PATH is stood in by a name that resolves to nothing, as under Herd's PHP-FPM.
        $resolved = (new NodeBinary($this->recordOf($gone), null, 'grout-no-such-node'))->resolve();
        $check = new ContentCheck(base_path('scripts/check-content.mjs'), (string) config('grout.workspace'), node: $resolved['binary'], nodeReason: $resolved['reason']);

        try {
            $check->check((object) ['a' => 'x'], '{"configVersion":1,"type":"object"}');
            $this->fail('a node that cannot run produced a verdict');
        } catch (ContentCheckFailed $e) {
            $this->assertStringContainsString('"grout-no-such-node" could not be run', $e->getMessage());
            $this->assertStringContainsString('PATH', $e->getMessage());
            $this->assertStringContainsString($gone, $e->getMessage());
            $this->assertStringContainsString('GROUT_NODE', $e->getMessage());
        }
    }

    #[Test]
    public function the_container_resolves_config_and_the_record_for_the_save_check(): void
    {
        $recorded = $this->executable('recorded-node');
        config(['grout.node' => null, 'grout.node_record' => $this->recordOf($recorded)]);

        $this->assertSame($recorded, app(NodeBinary::class)->resolve()['binary']);

        config(['grout.node' => '/opt/env/node']);
        $this->assertSame('/opt/env/node', app(NodeBinary::class)->resolve()['binary']);
    }
}
