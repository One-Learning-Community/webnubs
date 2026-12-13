<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;

/**
 * Part 2's author page on the AUTHORING COPY (quick task 260928-g4h, R3): the draft when one
 * exists, otherwise `widgets` exactly as before. So an entry added by composition can be opened
 * and configured, and a part-2 save never overwrites the published copy under a pending draft.
 */
class AuthorDraftTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const MCQ = 'widgets/webnubs-widget-mcq.js';

    private const VALID = '{"config":{"stem":"Which gas?","multipleAnswer":false,"options":[{"id":"a","label":"Oxygen","correct":true},{"id":"b","label":"Argon","correct":false}]},"configVersion":1}';

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
    }

    protected function tearDown(): void
    {
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    #[Test]
    public function an_entry_that_exists_only_in_the_draft_opens_needing_attention_and_all(): void
    {
        $publicId = $this->createContent();
        $mcq = $this->addWidget($publicId, self::MCQ, 'Pick the gas');

        $html = $this->get(self::authorUrl($publicId, $mcq))->assertOk()->getContent();

        $data = $this->authorData($html);
        $this->assertSame($mcq, $data->widget->widgetId);
        $this->assertEquals(new \stdClass, $data->widget->config);
        $this->assertSame([$mcq], array_column($data->preview->content->widgets, 'widgetId'), 'the preview carries the draft entry');
        $this->assertStringContainsString('joins the unpublished changes', self::text($html));
        $this->assertStringContainsString('href="'.route('author.compose', $publicId).'"', $html);
    }

    #[Test]
    public function a_save_under_a_draft_writes_the_draft_and_leaves_the_published_copy_byte_identical(): void
    {
        $published = self::columns('photosynthesis-demo')['widgets'];
        $this->addWidget('photosynthesis-demo', 'widgets/webnubs-estimate.js', 'Pending');

        $this->putRaw(self::authorUrl('photosynthesis-demo', 'photosynthesis-inputs'), self::VALID)
            ->assertOk()->assertExactJson(['ok' => true]);

        $columns = self::columns('photosynthesis-demo');
        $this->assertSame($published, $columns['widgets']);
        $draft = json_decode($columns['draft_widgets']);
        $this->assertSame('Which gas?', $draft[0]->config->stem);
        $this->assertCount(2, $draft, 'the pending add is still there');
    }

    #[Test]
    public function without_a_draft_a_save_writes_the_published_copy_in_one_update_and_says_nothing_of_drafts(): void
    {
        $updates = [];
        DB::listen(function ($query) use (&$updates) {
            if (preg_match('/^\s*update\s+"?content_instances"?/i', $query->sql) === 1) {
                $updates[] = $query->sql;
            }
        });

        $this->putRaw(self::authorUrl('photosynthesis-demo', 'photosynthesis-inputs'), self::VALID)
            ->assertOk()->assertExactJson(['ok' => true]);

        $this->assertCount(1, $updates);
        $this->assertStringContainsString('Which gas?', (string) self::columns('photosynthesis-demo')['widgets']);
        $this->assertNull(self::columns('photosynthesis-demo')['draft_widgets']);
        $this->assertStringNotContainsString('unpublished', self::text($this->get(self::authorUrl('photosynthesis-demo', 'photosynthesis-inputs'))->getContent()));
    }

    #[Test]
    public function a_saved_draft_entry_publishes_and_the_content_page_renders_it(): void
    {
        $publicId = $this->createContent();
        $mcq = $this->addWidget($publicId, self::MCQ, 'Pick the gas');
        $this->putRaw(self::authorUrl($publicId, $mcq), self::VALID)->assertOk()->assertExactJson(['ok' => true]);

        $this->op("/author/content/{$publicId}/publish")->assertOk()->assertExactJson(['ok' => true]);

        preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $this->get("/content/{$publicId}")->assertOk()->getContent(), $m);
        $this->assertSame('Which gas?', json_decode($m[1])->content->widgets[0]->config->stem);
        $this->assertNull(ContentInstance::where('public_id', $publicId)->sole()->draft_widgets);
    }

    #[Test]
    public function tokens_saved_under_a_draft_join_the_draft_like_the_config(): void
    {
        $published = self::columns('photosynthesis-demo')['widgets'];
        $this->addWidget('photosynthesis-demo', 'widgets/webnubs-estimate.js', 'Pending');

        $body = substr(self::VALID, 0, -1).',"tokens":{"--wn-accent":"#123456"}}';
        $this->putRaw(self::authorUrl('photosynthesis-demo', 'photosynthesis-inputs'), $body)
            ->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame($published, self::columns('photosynthesis-demo')['widgets']);
        $this->assertSame('#123456', json_decode(self::columns('photosynthesis-demo')['draft_widgets'])[0]->tokens->{'--wn-accent'});
    }
}
