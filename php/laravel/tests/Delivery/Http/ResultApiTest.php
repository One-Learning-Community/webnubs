<?php

namespace Tests\Delivery\Http;

use PHPUnit\Framework\Attributes\Test;
use WebNubs\Laravel\Delivery\Models\PlacementResult;

/**
 * PUT /webnubs/result/{content}: what the viewer's onResult reported for one placed entry, kept so
 * the host can show a container's grade. The viewer computes it; this stores the latest one.
 */
class ResultApiTest extends DeliveryTestCase
{
    private const RESULT_URL = '/webnubs/result/estimation-demo';

    private function body(array $overrides = []): string
    {
        return json_encode(array_merge([
            'widgetId' => self::NUB,
            'score' => ['state' => 'scored', 'value' => 0.75],
            'ungradable' => false,
            'aspects' => ['attempted' => true, 'responded' => true, 'complete' => false],
        ], $overrides));
    }

    #[Test]
    public function a_result_is_stored_and_a_later_one_replaces_it(): void
    {
        $learner = $this->useBearer('estimation-demo');
        $this->raw('PUT', self::RESULT_URL, $this->body())->assertOk()->assertExactJson(['ok' => true]);
        $this->raw('PUT', self::RESULT_URL, $this->body([
            'score' => ['state' => 'scored', 'value' => 1],
            'aspects' => ['attempted' => true, 'responded' => true, 'complete' => true],
        ]))->assertOk();

        $rows = PlacementResult::where('learner_key', $learner)->get();
        $this->assertCount(1, $rows);
        $this->assertSame('scored', $rows[0]->score_state);
        $this->assertEqualsWithDelta(1.0, (float) $rows[0]->score_value, 1e-9);
        $this->assertTrue((bool) $rows[0]->complete);
    }

    #[Test]
    public function an_absent_score_is_stored_as_absent_and_never_as_zero(): void
    {
        $learner = $this->useBearer('estimation-demo');
        $this->raw('PUT', self::RESULT_URL, $this->body(['score' => ['state' => 'absent'], 'ungradable' => true]))->assertOk();

        $row = PlacementResult::where('learner_key', $learner)->sole();
        $this->assertSame('absent', $row->score_state);
        $this->assertNull($row->score_value);
        $this->assertTrue((bool) $row->ungradable);
    }

    #[Test]
    public function a_malformed_result_is_unprocessable_and_stores_nothing(): void
    {
        $this->useBearer('estimation-demo');
        foreach ([
            ['score' => ['state' => 'scored']],
            ['score' => ['state' => 'scored', 'value' => 1.5]],
            ['score' => ['state' => 'absent', 'value' => 0]],
            ['score' => ['state' => 'nearly']],
            ['ungradable' => 'no'],
            ['aspects' => ['attempted' => true]],
            ['widgetId' => 7],
        ] as $overrides) {
            $this->raw('PUT', self::RESULT_URL, $this->body($overrides))->assertUnprocessable();
        }
        $this->assertSame(0, PlacementResult::count());
    }

    #[Test]
    public function a_widget_the_content_does_not_have_is_not_found(): void
    {
        $this->useBearer('estimation-demo');
        $this->raw('PUT', self::RESULT_URL, $this->body(['widgetId' => 'nobody']))->assertNotFound();
    }

    #[Test]
    public function another_contents_result_is_forbidden(): void
    {
        $this->useBearer('estimation-demo');
        $this->raw('PUT', '/webnubs/result/photosynthesis-demo', $this->body(['widgetId' => self::OTHER]))->assertForbidden();
    }
}
