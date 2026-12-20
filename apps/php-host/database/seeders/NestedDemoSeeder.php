<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * A container inside a container inside a container (CONTAINER-032): a stepper whose second step
 * is a video, and the video's second intermission is itself a stepper of two questions. The
 * outer stepper's last step waits for the whole video to be complete (CONTAINER-033), and the
 * video waits for each intermission before playing on.
 */
class NestedDemoSeeder extends Seeder
{
    public function run(): void
    {
        $policies = ['aggregationPolicy' => 'mean', 'unattemptedChildPolicy' => 'count-as-zero'];

        ContentInstance::updateOrCreate(['public_id' => 'nested-demo'], [
            'title' => 'Plants in space, a lesson in three steps',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'nested-lesson',
                    'module' => 'widgets/webnubs-widget-container.js',
                    'configVersion' => 2,
                    // Where each step goes: the slots below, in the same order (ENVELOPE-048).
                    'config' => ['steps' => [['slot' => 'warm-up'], ['slot' => 'watch'], ['slot' => 'recap']]],
                    'slots' => [
                        ['slotId' => 'warm-up', 'childWidgetId' => 'nested-warm-up', 'label' => 'Warm up'],
                        ['slotId' => 'watch', 'childWidgetId' => 'nested-video', 'label' => 'Watch and check in'],
                        ['slotId' => 'recap', 'childWidgetId' => 'nested-recap', 'label' => 'Recap'],
                    ],
                    ...$policies,
                    'gates' => [
                        ['slotId' => 'watch', 'observedSlotId' => 'warm-up', 'aspect' => 'complete', 'equals' => true],
                        ['slotId' => 'recap', 'observedSlotId' => 'watch', 'aspect' => 'complete', 'equals' => true],
                    ],
                ],
                [
                    'widgetId' => 'nested-warm-up',
                    'module' => 'widgets/webnubs-widget-true-false.js',
                    'configVersion' => 2,
                    'config' => [
                        'statement' => 'Plants can grow without sunlight if they get another source of light.',
                        'answer' => 'true',
                        'trueFeedback' => 'Right. Plants need light, and it does not have to come from the Sun.',
                        'falseFeedback' => 'They can. Any light of the right colours will do, which is how plants grow in space.',
                        'maxAttempts' => 2,
                    ],
                ],
                [
                    'widgetId' => 'nested-video',
                    'module' => 'widgets/webnubs-widget-video.js',
                    'configVersion' => 2,
                    'config' => [
                        'provider' => 'youtube',
                        'videoId' => 's8ycVQ5jWMo',
                        'title' => 'NASA eClips: Our World, Plants in Space',
                        'intermissions' => [
                            ['at' => 30, 'slot' => 'light'],
                            ['at' => 90, 'slot' => 'quiz'],
                        ],
                    ],
                    'slots' => [
                        ['slotId' => 'light', 'childWidgetId' => 'nested-light', 'label' => 'What plants need'],
                        ['slotId' => 'quiz', 'childWidgetId' => 'nested-quiz', 'label' => 'A two-question quiz'],
                    ],
                    ...$policies,
                    'gates' => [
                        ['slotId' => 'quiz', 'observedSlotId' => 'light', 'aspect' => 'complete', 'equals' => true],
                    ],
                ],
                [
                    'widgetId' => 'nested-light',
                    'module' => 'widgets/webnubs-widget-true-false.js',
                    'configVersion' => 2,
                    'config' => [
                        'statement' => 'Plants use **light** to make their own food.',
                        'answer' => 'true',
                        'trueFeedback' => 'Right. In photosynthesis, plants use light energy to turn water and carbon dioxide into sugar.',
                        'falseFeedback' => 'It is true. Light is the energy source for photosynthesis.',
                        'maxAttempts' => 2,
                    ],
                ],
                [
                    'widgetId' => 'nested-quiz',
                    'module' => 'widgets/webnubs-widget-container.js',
                    'configVersion' => 2,
                    // Where each step goes: the slots below, in the same order (ENVELOPE-048).
                    'config' => ['steps' => [['slot' => 'leds'], ['slot' => 'gas']]],
                    'slots' => [
                        ['slotId' => 'leds', 'childWidgetId' => 'nested-leds', 'label' => 'Light for growing'],
                        ['slotId' => 'gas', 'childWidgetId' => 'nested-gas', 'label' => 'What plants give off'],
                    ],
                    ...$policies,
                ],
                [
                    'widgetId' => 'nested-leds',
                    'module' => 'widgets/webnubs-widget-mcq.js',
                    'configVersion' => 1,
                    'config' => [
                        'stem' => 'What does NASA use to give plants light in space?',
                        'multipleAnswer' => false,
                        'options' => [
                            ['id' => 'leds', 'label' => 'LED lights', 'correct' => true],
                            ['id' => 'mirrors', 'label' => 'Mirrors that catch sunlight', 'correct' => false],
                            ['id' => 'none', 'label' => 'Nothing: plants grow in the dark in space', 'correct' => false],
                        ],
                        'passThreshold' => 1,
                        'maxAttempts' => 2,
                        'scorePolicy' => 'highest',
                    ],
                ],
                [
                    'widgetId' => 'nested-gas',
                    'module' => 'widgets/webnubs-widget-fill-blanks.js',
                    'configVersion' => 1,
                    'config' => [
                        'passage' => 'Plants take in carbon dioxide and give off {{oxygen}}.',
                    ],
                ],
                [
                    'widgetId' => 'nested-recap',
                    'module' => 'widgets/webnubs-widget-true-false.js',
                    'configVersion' => 2,
                    'config' => [
                        'statement' => 'Astronauts grow plants under LED lights.',
                        'answer' => 'true',
                        'trueFeedback' => 'Right. LEDs give plants the light they need, far from the Sun.',
                        'falseFeedback' => 'They do. The video showed plants growing under LEDs on the space station.',
                        'maxAttempts' => 2,
                    ],
                ],
            ],
        ]);
    }
}
