<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * `true-false-solid-demo`: the Solid build of true-false (`widgets/true-false-solid`) with the
 * same config as `true-false-demo`, so the two pages differ only in the framework under the
 * widget. It touches only its own row, so it is safe to run on its own:
 *
 *     php artisan db:seed --class=TrueFalseSolidDemoSeeder
 *
 * The config is the nub's own `demoConfig` in `widgets/true-false-solid/test/distribution.test.mjs`,
 * which is itself the Lit widget's, byte for byte.
 */
class TrueFalseSolidDemoSeeder extends Seeder
{
    public function run(): void
    {
        ContentInstance::updateOrCreate(['public_id' => 'true-false-solid-demo'], [
            'title' => 'True or false check, built with Solid',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'boiling-point-statement-solid',
                    'module' => 'widgets/webnubs-widget-true-false-solid.js',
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
