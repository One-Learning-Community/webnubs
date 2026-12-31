<?php

namespace App\Grout;

use RuntimeException;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Registry\Models\InstalledModule;

class LessonContent implements ContentResolver
{
    public function __construct(private ModuleReferences $modules) {}

    public function find(string $contentId): ?PublishedContent
    {
        if ($contentId !== 'lesson-1') {
            return null;
        }

        $widget = InstalledModule::current()->firstWhere('name', '@webnubs/widget-true-false')
            ?? throw new RuntimeException('The true or false widget is not installed yet.');

        $content = [
            'schemaVersion' => 1,
            'contentInstanceId' => $contentId,
            'widgets' => [
                [
                    'widgetId' => 'question-1',
                    'module' => $this->modules->for($widget),
                    'configVersion' => 2,
                    'config' => [
                        'statement' => 'Sound travels faster through water than through air.',
                        'answer' => 'true',
                        'trueFeedback' => 'It is about four times faster in water.',
                        'falseFeedback' => 'Water is harder to compress than air, so sound moves through it faster.',
                    ],
                ],
            ],
        ];

        // The package reads content as JSON objects, not PHP arrays.
        return new PublishedContent($contentId, json_decode(json_encode($content)), 'Lesson 1');
    }
}
