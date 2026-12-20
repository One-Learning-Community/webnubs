<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * `mixed-frameworks-demo`: one Lit container whose steps are a Lit true-false and a Solid
 * true-false. Two widget frameworks on one page, meeting only through the protocol: the page's
 * import map carries `lit` and `solid-js` once each, and the container's gate and mean score
 * run across both. It touches only its own row:
 *
 *     php artisan db:seed --class=MixedFrameworksDemoSeeder
 *
 * As in `unit-review`, the children, labels, policies and gate live on the container's entry,
 * and its config places the two slots in order (ENVELOPE-048). The solid step is gated on the
 * Lit step having been answered.
 */
class MixedFrameworksDemoSeeder extends Seeder
{
    public function run(): void
    {
        $config = [
            'statement' => 'Water boils at **100 °C** at sea level.',
            'answer' => 'true',
            'trueFeedback' => 'Right. At sea level, air pressure sets the boiling point of pure water at 100 °C.',
            'falseFeedback' => 'It is true. At sea level pure water boils at 100 °C; the boiling point falls as altitude rises.',
            'maxAttempts' => 2,
        ];

        ContentInstance::updateOrCreate(['public_id' => 'mixed-frameworks-demo'], [
            'title' => 'A Lit step and a Solid step',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'mixed-steps',
                    'module' => 'widgets/webnubs-widget-container.js',
                    'configVersion' => 2,
                    // Where each step goes: the slots below, in the same order (ENVELOPE-048).
                    'config' => ['steps' => [['slot' => 'lit-step'], ['slot' => 'solid-step']]],
                    'slots' => [
                        ['slotId' => 'lit-step', 'childWidgetId' => 'mixed-lit-true-false', 'label' => 'Built with Lit'],
                        ['slotId' => 'solid-step', 'childWidgetId' => 'mixed-solid-true-false', 'label' => 'Built with Solid'],
                    ],
                    'aggregationPolicy' => 'mean',
                    'unattemptedChildPolicy' => 'count-as-zero',
                    'gates' => [
                        ['slotId' => 'solid-step', 'observedSlotId' => 'lit-step', 'aspect' => 'responded', 'equals' => true],
                    ],
                ],
                [
                    'widgetId' => 'mixed-lit-true-false',
                    'module' => 'widgets/webnubs-widget-true-false.js',
                    'configVersion' => 2,
                    'config' => $config,
                ],
                [
                    'widgetId' => 'mixed-solid-true-false',
                    'module' => 'widgets/webnubs-widget-true-false-solid.js',
                    'configVersion' => 2,
                    'config' => $config,
                ],
            ],
        ]);
    }
}
