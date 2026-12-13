<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * The four content instances the host conformance tier opens (D-08), and the reset before a run.
 *
 * The tier's descriptor (conformance/grout-host.json) asks for
 * `/content/grout-conformance-{case}`, which is the real content route, so each case is an
 * ordinary content instance mounting the probe with its case in `config`, the way any widget
 * receives its configuration. The two keying cases are two DIFFERENT instances mounting the SAME
 * widgetId: that pair is what shows whether learner state is keyed by the tuple.
 *
 * Every run also deletes the learner state, events and incidents stored against these four
 * instances, and nothing else, so each tier run starts from an empty log (the operator-log
 * adapter cannot tell one run's incidents from another's).
 *
 * NOT called by DatabaseSeeder. Run it explicitly:
 *   php artisan db:seed --class=ConformanceContentSeeder
 * It refuses unless `grout.conformance.enabled` is strictly true.
 */
class ConformanceContentSeeder extends Seeder
{
    public const CASES = ['channel', 'state-budget', 'state-keying-a', 'state-keying-b'];

    public const PREFIX = 'grout-conformance-';

    public const WIDGET_ID = 'grout-host-probe';

    public const MODULE = 'widgets/grout-host-probe.js';

    public function run(): void
    {
        if (config('grout.conformance.enabled') !== true) {
            throw new RuntimeException('Conformance content is seeded only where grout.conformance.enabled is strictly true '
                .'(by default, APP_ENV=local). Nothing was seeded.');
        }

        $ids = [];
        foreach (self::CASES as $case) {
            $content = ContentInstance::updateOrCreate(['public_id' => self::PREFIX.$case], [
                'title' => "Conformance probe: {$case}",
                'schema_version' => 1,
                'conformance' => true,
                'widgets' => [
                    [
                        'widgetId' => self::WIDGET_ID,
                        'module' => self::MODULE,
                        'configVersion' => 1,
                        'config' => (object) ['case' => $case],
                    ],
                ],
            ]);
            $ids[] = $content->public_id;
        }

        DB::transaction(function () use ($ids) {
            foreach (['webnubs_learner_states', 'webnubs_learning_events', 'webnubs_state_incidents'] as $table) {
                DB::table($table)->whereIn('content_id', $ids)->delete();
            }
        });
    }
}
