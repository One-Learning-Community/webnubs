<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * `true-false-demo`: one webnubs-true-false, the first widget built from the nub kit
 * (`packages/nub-kit`). It touches only its own row, so it is safe to run on its own against a database
 * that already holds content:
 *
 *     php artisan db:seed --class=TrueFalseDemoSeeder
 *
 * The config is the nub's own `demoConfig` in `widgets/true-false/test/distribution.test.mjs`,
 * byte for byte: the configured A11Y-020 grade mounts exactly that, and TrueFalseNubTest holds
 * the two together.
 */
class TrueFalseDemoSeeder extends Seeder
{
    public function run(): void
    {
        ContentInstance::updateOrCreate(['public_id' => 'true-false-demo'], [
            'title' => 'True or false check',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'boiling-point-statement',
                    'module' => 'widgets/webnubs-widget-true-false.js',
                    'configVersion' => 1,
                    'config' => [
                        'statement' => 'Water boils at **100 °C** at sea level.',
                        'answer' => true,
                        'trueFeedback' => 'Right. At sea level, air pressure sets the boiling point of pure water at 100 °C.',
                        'falseFeedback' => 'It is true. At sea level pure water boils at 100 °C; the boiling point falls as altitude rises.',
                        'maxAttempts' => 2,
                    ],
                ],
            ],
        ]);
    }
}
