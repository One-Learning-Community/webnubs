<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

class DemoContentSeeder extends Seeder
{
    public function run(): void
    {
        ContentInstance::updateOrCreate(['public_id' => 'photosynthesis-demo'], [
            'title' => 'Photosynthesis check',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'photosynthesis-inputs',
                    'module' => 'widgets/webnubs-widget-mcq.js',
                    'configVersion' => 1,
                    'config' => [
                        'stem' => 'Which single input does photosynthesis take **from the air**?',
                        'multipleAnswer' => false,
                        'options' => [
                            ['id' => 'co2', 'label' => 'Carbon dioxide', 'correct' => true],
                            ['id' => 'water', 'label' => 'Water', 'correct' => false],
                            ['id' => 'glucose', 'label' => 'Glucose', 'correct' => false],
                        ],
                        'passThreshold' => 1,
                        'maxAttempts' => 3,
                        'scorePolicy' => 'highest',
                    ],
                ],
            ],
        ]);

        ContentInstance::updateOrCreate(['public_id' => 'estimation-demo'], [
            'title' => 'Estimation check',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'estimation-seconds-per-day',
                    'module' => 'widgets/webnubs-widget-mcq.js',
                    'configVersion' => 1,
                    'config' => [
                        'stem' => 'Roughly how many seconds are there in one day?',
                        'multipleAnswer' => false,
                        'options' => [
                            ['id' => 's8k', 'label' => 'About 8,600', 'correct' => false],
                            ['id' => 's86k', 'label' => 'About 86,000', 'correct' => true],
                            ['id' => 's860k', 'label' => 'About 860,000', 'correct' => false],
                        ],
                        'passThreshold' => 1,
                        'maxAttempts' => 3,
                        'scorePolicy' => 'highest',
                    ],
                ],
                [
                    'widgetId' => 'estimation-earth-circumference',
                    'module' => 'widgets/webnubs-estimate.js',
                    'configVersion' => 1,
                    'config' => [
                        'prompt' => 'Estimate the distance around the Earth at the equator.',
                        'answer' => 40075,
                        'tolerance' => 2000,
                        'unit' => 'km',
                    ],
                ],
            ],
        ]);

        // One first-party container holding a first-party MCQ, the third-party webnubs-estimate
        // nub and a short answer. Which child fills each slot, its label, the policies and the
        // gates live on the container's ENTRY (§11, ENVELOPE-031..035); its config places the
        // slots, one step per slot in the same order (FORM-056, ENVELOPE-048).
        ContentInstance::updateOrCreate(['public_id' => 'unit-review'], [
            'title' => 'Unit review',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'unit-review-steps',
                    'module' => 'widgets/webnubs-widget-container.js',
                    'configVersion' => 2,
                    // Where each step goes: the slots below, in the same order (ENVELOPE-048).
                    'config' => ['steps' => [['slot' => 'check'], ['slot' => 'estimate'], ['slot' => 'reflect']]],
                    'slots' => [
                        ['slotId' => 'check', 'childWidgetId' => 'unit-review-oxygen', 'label' => 'Which gas plants release'],
                        ['slotId' => 'estimate', 'childWidgetId' => 'unit-review-hours-per-week', 'label' => 'Hours in a week'],
                        ['slotId' => 'reflect', 'childWidgetId' => 'unit-review-reflection', 'label' => 'How you estimated'],
                    ],
                    'aggregationPolicy' => 'mean',
                    'unattemptedChildPolicy' => 'count-as-zero',
                    'gates' => [
                        ['slotId' => 'reflect', 'observedSlotId' => 'estimate', 'aspect' => 'responded', 'equals' => true],
                    ],
                ],
                [
                    'widgetId' => 'unit-review-oxygen',
                    'module' => 'widgets/webnubs-widget-mcq.js',
                    'configVersion' => 1,
                    'config' => [
                        'stem' => 'Which gas do plants **release** during photosynthesis?',
                        'multipleAnswer' => false,
                        'options' => [
                            ['id' => 'oxygen', 'label' => 'Oxygen', 'correct' => true],
                            ['id' => 'co2', 'label' => 'Carbon dioxide', 'correct' => false],
                            ['id' => 'nitrogen', 'label' => 'Nitrogen', 'correct' => false],
                        ],
                        'passThreshold' => 1,
                        'maxAttempts' => 3,
                        'scorePolicy' => 'highest',
                    ],
                ],
                [
                    'widgetId' => 'unit-review-hours-per-week',
                    'module' => 'widgets/webnubs-estimate.js',
                    'configVersion' => 1,
                    'config' => [
                        'prompt' => 'Estimate how many hours there are in one week.',
                        'answer' => 168,
                        'tolerance' => 10,
                        'unit' => 'hours',
                    ],
                ],
                [
                    'widgetId' => 'unit-review-reflection',
                    'module' => 'widgets/webnubs-widget-short-answer.js',
                    'configVersion' => 1,
                    'config' => [
                        'itemId' => 'unit-review-reflection',
                        'prompt' => 'In a sentence or two, explain how you made your estimate.',
                    ],
                ],
            ],
        ]);

        // One of each leaf, top level. Every config satisfies its widget's own
        // form-schema.json (SeededConfigSchemaTest); webnubs-estimate ships none (FORM-001).
        ContentInstance::updateOrCreate(['public_id' => 'widget-gallery'], [
            'title' => 'Widget gallery',
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => 'gallery-flashcard',
                    'module' => 'widgets/webnubs-widget-flashcard.js',
                    'configVersion' => 1,
                    'config' => [
                        'cards' => [
                            ['id' => 'photosynthesis', 'front' => 'Photosynthesis', 'back' => 'How plants turn light, water and carbon dioxide into sugar'],
                            ['id' => 'chlorophyll', 'front' => 'Chlorophyll', 'back' => 'The green pigment that absorbs light'],
                        ],
                    ],
                ],
                [
                    'widgetId' => 'gallery-ordering',
                    'module' => 'widgets/webnubs-widget-ordering.js',
                    'configVersion' => 1,
                    'config' => [
                        'itemId' => 'gallery-ordering',
                        'prompt' => 'Put these planets in order, nearest the Sun first.',
                        'items' => [
                            ['id' => 'mercury', 'label' => 'Mercury'],
                            ['id' => 'venus', 'label' => 'Venus'],
                            ['id' => 'earth', 'label' => 'Earth'],
                            ['id' => 'mars', 'label' => 'Mars'],
                        ],
                    ],
                ],
                [
                    'widgetId' => 'gallery-rating',
                    'module' => 'widgets/webnubs-widget-rating.js',
                    'configVersion' => 1,
                    'config' => [
                        'itemId' => 'gallery-rating',
                        'prompt' => 'How confident do you feel about this unit?',
                        'points' => [
                            ['id' => 'low', 'label' => 'Not confident'],
                            ['id' => 'some', 'label' => 'Somewhat confident'],
                            ['id' => 'very', 'label' => 'Very confident'],
                        ],
                    ],
                ],
                [
                    'widgetId' => 'gallery-short-answer',
                    'module' => 'widgets/webnubs-widget-short-answer.js',
                    'configVersion' => 1,
                    'config' => [
                        'itemId' => 'gallery-short-answer',
                        'prompt' => 'What is one question you still have?',
                    ],
                ],
                [
                    'widgetId' => 'gallery-mcq',
                    'module' => 'widgets/webnubs-widget-mcq.js',
                    'configVersion' => 1,
                    'config' => [
                        'stem' => 'Which planet is **largest**?',
                        'multipleAnswer' => false,
                        'options' => [
                            ['id' => 'jupiter', 'label' => 'Jupiter', 'correct' => true],
                            ['id' => 'saturn', 'label' => 'Saturn', 'correct' => false],
                            ['id' => 'earth', 'label' => 'Earth', 'correct' => false],
                        ],
                        'passThreshold' => 1,
                        'maxAttempts' => 3,
                        'scorePolicy' => 'highest',
                    ],
                ],
                [
                    'widgetId' => 'gallery-estimate',
                    'module' => 'widgets/webnubs-estimate.js',
                    'configVersion' => 1,
                    'config' => [
                        'prompt' => 'Estimate the height of Mount Everest.',
                        'answer' => 8849,
                        'tolerance' => 300,
                        'unit' => 'm',
                    ],
                ],
            ],
        ]);
    }
}
