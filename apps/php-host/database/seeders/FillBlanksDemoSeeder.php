<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * `fill-blanks-demo` (typed) and `word-bank-demo`: one webnubs-fill-blanks each, the same passage in
 * both presentations. It touches only its own two rows, so it is safe to run on its own against
 * a database that already holds content:
 *
 *     php artisan db:seed --class=FillBlanksDemoSeeder
 *
 * The configs are the nub's own `demoConfig` and `wordBankConfig` in
 * `widgets/fill-blanks/test/distribution.test.mjs`, byte for byte: the configured A11Y-020
 * grades mount exactly those, and FillBlanksNubTest holds the three together.
 */
class FillBlanksDemoSeeder extends Seeder
{
    private const PASSAGE = 'The capital of France is {{Paris|paris}}. It stands on the {{Seine}}, and its best-known tower is the {{Eiffel Tower|Eiffel}}.';

    public function run(): void
    {
        $this->seed('fill-blanks-demo', 'Fill in the blanks check', 'paris-typed', [
            'instructions' => 'Fill in the missing words.',
            'passage' => self::PASSAGE,
            'maxAttempts' => 3,
            'showAnswers' => true,
        ]);

        $this->seed('word-bank-demo', 'Word bank check', 'paris-word-bank', [
            'instructions' => 'Choose the missing words from the bank.',
            'passage' => self::PASSAGE,
            'presentation' => 'word-bank',
            'distractors' => [['word' => 'Loire'], ['word' => 'Lyon']],
            'maxAttempts' => 3,
            'showAnswers' => true,
        ]);
    }

    /** @param array<string, mixed> $config */
    private function seed(string $publicId, string $title, string $widgetId, array $config): void
    {
        ContentInstance::updateOrCreate(['public_id' => $publicId], [
            'title' => $title,
            'schema_version' => 1,
            'widgets' => [
                [
                    'widgetId' => $widgetId,
                    'module' => 'widgets/webnubs-widget-fill-blanks.js',
                    'configVersion' => 1,
                    'config' => $config,
                ],
            ],
        ]);
    }
}
