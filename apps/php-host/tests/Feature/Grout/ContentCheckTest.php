<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\ContentCheck;
use App\Grout\Authoring\ContentCheckFailed;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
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
    public function an_asset_ref_is_checked_against_the_documents_metadata(): void
    {
        $config = json_decode(json_encode(['cards' => [
            ['front' => 'Leaf', 'back' => 'A leaf.', 'image' => ['src' => 'https://example.test/leaf.png', 'alt' => 'A green leaf']],
        ]]));
        $metadata = (object) ['assets' => [(object) ['source' => 'https://example.test/leaf.png', 'title' => 'A leaf']]];

        $this->assertTrue(app(ContentCheck::class)->check($config, self::schema('flashcard'), $metadata)['valid']);
        $this->assertSame('/cards/0/image/src', app(ContentCheck::class)->check($config, self::schema('flashcard'))['errors'][0]['pointer'] ?? null);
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
        // The stepper's steps are required (revision 2): `{}` is an object missing them, `[]` is not an object at all.
        $empty = app(ContentCheck::class)->check(new \stdClass, self::schema('container'));
        $this->assertSame([['pointer' => '/steps']], $empty['needsAttention']);
        $this->assertFalse($empty['valid']);
        $this->assertSame(
            ['needsAttention' => [], 'valid' => true, 'errors' => []],
            app(ContentCheck::class)->check((object) ['steps' => []], self::schema('container')),
        );
        $this->assertFalse(app(ContentCheck::class)->check([], self::schema('container'))['valid'], '[] is not {}');
    }

    #[Test]
    public function a_form_schema_that_is_not_json_fails_closed(): void
    {
        $this->expectException(ContentCheckFailed::class);
        app(ContentCheck::class)->check(self::mcq(), '{"configVersion":');
    }

    #[Test]
    public function a_form_schema_that_is_not_an_object_fails_closed(): void
    {
        $this->expectException(ContentCheckFailed::class);
        app(ContentCheck::class)->check(self::mcq(), '[]');
    }

    #[Test]
    public function the_check_needs_no_node(): void
    {
        $schema = self::schema('mcq');
        config(['grout.node' => "{$this->base}/no-such-node", 'grout.workspace' => $this->base]);

        $this->assertTrue(app(ContentCheck::class)->check(self::mcq(), $schema)['valid']);
    }
}
