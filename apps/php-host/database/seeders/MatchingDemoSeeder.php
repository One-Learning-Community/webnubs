<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * `matching-demo`: one webnubs-matching, four countries to their capitals with one distractor. It
 * touches only its own row, so it is safe to run on its own against a database that already
 * holds content:
 *
 *     php artisan db:seed --class=MatchingDemoSeeder
 *
 * The config is the nub's own `demoConfig` in `widgets/matching/test/distribution.test.mjs`,
 * byte for byte: the configured A11Y-020 grade mounts exactly that, and MatchingNubTest holds the
 * two together.
 */
class MatchingDemoSeeder extends Seeder
{
    public function run(): void
    {
        ContentInstance::updateOrCreate(['public_id' => 'matching-demo'], [
            'title' => 'Matching check',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'capitals-matching',
                    'module' => 'widgets/webnubs-widget-matching.js',
                    'configVersion' => 1,
                    'config' => [
                        'instructions' => 'Match each country to its capital.',
                        'pairs' => [
                            ['prompt' => '**France**', 'answer' => 'Paris'],
                            ['prompt' => 'Italy', 'answer' => 'Rome'],
                            ['prompt' => 'Spain', 'answer' => 'Madrid'],
                            ['prompt' => 'Norway', 'answer' => 'Oslo'],
                        ],
                        'distractors' => [['text' => 'Lisbon']],
                        'maxAttempts' => 3,
                        'showAnswers' => true,
                    ],
                ],
            ],
        ]);
    }
}
