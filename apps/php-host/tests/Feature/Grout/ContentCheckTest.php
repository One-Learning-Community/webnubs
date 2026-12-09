<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\ContentCheck;
use App\Grout\Authoring\ContentCheckFailed;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\Process\ExecutableFinder;
use Tests\TestCase;

/**
 * The server's copy of the browser's two checks (FORM-026, MIGRATE-044), run in node: the
 * workspace's own deriveNeedsAttention and @webnubs/content-validate, called by path. The first
 * group runs them for real; the second proves the transport fails closed with stand-in scripts.
 */
class ContentCheckTest extends TestCase
{
    private string $base;

    protected function setUp(): void
    {
        parent::setUp();

        $this->base = sys_get_temp_dir().'/grout-check-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->base);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->base);

        parent::tearDown();
    }

    private static function schema(string $widget): string
    {
        return (string) file_get_contents(config('grout.workspace')."/widgets/{$widget}/form-schema.json");
    }

    private static function mcq(): object
    {
        return json_decode(json_encode([
            'stem' => 'Which gas?',
            'multipleAnswer' => false,
            'options' => [
                ['id' => 'a', 'label' => 'Oxygen', 'correct' => true],
                ['id' => 'b', 'label' => 'Argon', 'correct' => false],
            ],
        ]));
    }

    #[Test]
    public function a_valid_config_passes_both_checks(): void
    {
        $result = app(ContentCheck::class)->check(self::mcq(), self::schema('mcq'));

        $this->assertSame(['needsAttention' => [], 'valid' => true, 'errors' => []], $result);
    }

    #[Test]
    public function a_required_field_with_no_value_needs_attention(): void
    {
        $config = self::mcq();
        unset($config->stem);

        $this->assertSame([['pointer' => '/stem']], app(ContentCheck::class)->check($config, self::schema('mcq'))['needsAttention']);
    }

    #[Test]
    public function an_empty_option_list_is_a_validation_error_at_options(): void
    {
        $config = self::mcq();
        $config->options = [];

        $result = app(ContentCheck::class)->check($config, self::schema('mcq'));

        $this->assertSame([], $result['needsAttention']);
        $this->assertFalse($result['valid']);
        $this->assertContains('/options', array_column($result['errors'], 'pointer'));
        foreach ($result['errors'] as $error) {
            $this->assertSame(['pointer', 'keyword', 'message'], array_keys($error));
        }
    }

    #[Test]
    public function an_empty_object_is_checked_as_an_object(): void
    {
        $this->assertSame(
            ['needsAttention' => [], 'valid' => true, 'errors' => []],
            app(ContentCheck::class)->check(new \stdClass, self::schema('container')),
        );
        $this->assertFalse(app(ContentCheck::class)->check([], self::schema('container'))['valid'], '[] is not {}');
    }

    /** @return array<string, array{string}> */
    public static function brokenScripts(): array
    {
        return [
            'exit 1' => ['process.exit(1);'],
            'not JSON' => ["process.stdout.write('ok');"],
            'valid with errors' => ["process.stdout.write(JSON.stringify({needsAttention: [], valid: true, errors: [{pointer: '', keyword: 'x', message: 'm'}]}));"],
            'invalid without errors' => ['process.stdout.write(JSON.stringify({needsAttention: [], valid: false, errors: []}));'],
            'needsAttention not a list' => ["process.stdout.write(JSON.stringify({needsAttention: {pointer: '/a'}, valid: true, errors: []}));"],
            'a pointer that is not a string' => ['process.stdout.write(JSON.stringify({needsAttention: [{pointer: 1}], valid: true, errors: []}));'],
            'a missing member' => ['process.stdout.write(JSON.stringify({needsAttention: [], valid: true}));'],
            'an extra member' => ['process.stdout.write(JSON.stringify({needsAttention: [], valid: true, errors: [], ok: true}));'],
        ];
    }

    #[Test]
    #[DataProvider('brokenScripts')]
    public function a_check_whose_run_is_not_a_verdict_fails_closed(string $script): void
    {
        $check = $this->standIn("for await (const _ of process.stdin);\n{$script}\n");

        $this->expectException(ContentCheckFailed::class);
        $check->check(self::mcq(), self::schema('mcq'));
    }

    #[Test]
    public function a_check_that_times_out_fails_closed(): void
    {
        $check = $this->standIn('await new Promise((resolve) => setTimeout(resolve, 5000));', 1);

        $this->expectException(ContentCheckFailed::class);
        $check->check(self::mcq(), self::schema('mcq'));
    }

    #[Test]
    public function a_check_with_no_validator_to_run_fails_closed(): void
    {
        $check = new ContentCheck(base_path('scripts/check-content.mjs'), $this->base);

        $this->expectException(ContentCheckFailed::class);
        $this->expectExceptionMessage('content-validate');
        $check->check(self::mcq(), self::schema('mcq'));
    }

    #[Test]
    public function the_node_binary_is_configurable_and_a_missing_one_fails_closed_naming_the_setting(): void
    {
        config(['grout.node' => "{$this->base}/no-such-node"]);

        try {
            app(ContentCheck::class)->check(self::mcq(), self::schema('mcq'));
            $this->fail('a missing node binary produced a verdict');
        } catch (ContentCheckFailed $e) {
            $this->assertStringContainsString('GROUT_NODE', $e->getMessage());
        }

        config(['grout.node' => PHP_OS_FAMILY === 'Windows' ? 'node' : (string) (new ExecutableFinder)->find('node')]);
        $this->assertTrue(app(ContentCheck::class)->check(self::mcq(), self::schema('mcq'))['valid'], 'an absolute node path works');
    }

    private function standIn(string $js, int $timeoutSeconds = 30): ContentCheck
    {
        $script = "{$this->base}/stand-in-check.mjs";
        file_put_contents($script, $js);

        return new ContentCheck($script, (string) config('grout.workspace'), $timeoutSeconds);
    }
}
