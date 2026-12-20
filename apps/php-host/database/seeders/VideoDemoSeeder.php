<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * `video-demo`: a NASA video ("Our World: Plants in Space", s8ycVQ5jWMo) with three
 * intermissions: a true-or-false, a multiple-choice question and a fill-in-the-blanks. Each
 * intermission's time is in the video's own config, beside the slot it opens (config v2), and
 * the gates are the "Require answers" chain the editor writes: each intermission opens when the
 * one before it is complete, so the video stops at the first one not yet answered. It touches only its own row:
 *
 *     php artisan db:seed --class=VideoDemoSeeder
 *
 * Needs @webnubs/widget-video installed, at config revision 2.
 */
class VideoDemoSeeder extends Seeder
{
    public function run(): void
    {
        ContentInstance::updateOrCreate(['public_id' => 'video-demo'], [
            'title' => 'Plants in space, with three check-ins',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'plants-video',
                    'module' => 'widgets/webnubs-widget-video.js',
                    'configVersion' => 2,
                    'config' => [
                        'provider' => 'youtube',
                        'videoId' => 's8ycVQ5jWMo',
                        'title' => 'NASA eClips: Our World, Plants in Space',
                        'intermissions' => [
                            ['at' => 30, 'slot' => 'light'],
                            ['at' => 90, 'slot' => 'leds'],
                            ['at' => 150, 'slot' => 'recap'],
                        ],
                    ],
                    'slots' => [
                        ['slotId' => 'light', 'childWidgetId' => 'video-true-false', 'label' => 'What plants need'],
                        ['slotId' => 'leds', 'childWidgetId' => 'video-mcq', 'label' => 'Light for growing'],
                        ['slotId' => 'recap', 'childWidgetId' => 'video-fill-blanks', 'label' => 'Recap'],
                    ],
                    'aggregationPolicy' => 'mean',
                    'unattemptedChildPolicy' => 'count-as-zero',
                    'gates' => [
                        ['slotId' => 'leds', 'observedSlotId' => 'light', 'aspect' => 'complete', 'equals' => true],
                        ['slotId' => 'recap', 'observedSlotId' => 'leds', 'aspect' => 'complete', 'equals' => true],
                    ],
                ],
                [
                    'widgetId' => 'video-true-false',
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
                    'widgetId' => 'video-mcq',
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
                    'widgetId' => 'video-fill-blanks',
                    'module' => 'widgets/webnubs-widget-fill-blanks.js',
                    'configVersion' => 1,
                    'config' => [
                        'passage' => 'Plants take in carbon dioxide and give off {{oxygen}}.',
                    ],
                ],
            ],
        ]);
    }
}
