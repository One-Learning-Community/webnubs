<?php

namespace Tests\Authoring;

use Tests\Registry\InstallsDistributions;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Three real installs, files and all: a question with settings to get wrong, a stepper that holds
 * other widgets, and a plain widget with no form schema. Entries are built as the editor writes them.
 */
trait InstallsWidgets
{
    use InstallsDistributions;

    protected InstalledModule $question;

    protected InstalledModule $steps;

    protected InstalledModule $plain;

    protected function installWidgets(): void
    {
        $this->setUpDistributionRoots();
        config(['webnubs.delivery.assets_url' => 'https://app.test/grout']);

        $this->question = $this->installQuestion();
        $this->steps = $this->installWidget('@acme/steps', 'steps.js', 'export const steps = 1;', [
            'configVersion' => 2,
            'type' => 'object',
            'required' => ['steps'],
            'properties' => ['steps' => [
                'type' => 'array',
                'x-grout' => ['field' => 'repeat', 'label' => 'steps.label'],
                'items' => [
                    'type' => 'object',
                    'required' => ['slot'],
                    'properties' => ['slot' => ['type' => 'string', 'minLength' => 1, 'x-grout' => ['field' => 'slot', 'label' => 'step.label']]],
                ],
            ]],
        ]);
        $this->plain = $this->installWidget('@acme/plain', 'plain.js', 'export const plain = 1;', null);
    }

    /** The question widget; other bytes make another version of it. */
    protected function installQuestion(string $bytes = 'export const question = 1;', int $configVersion = 1, array $extra = [], array $descriptor = []): InstalledModule
    {
        return $this->installWidget('@acme/question', 'question.js', $bytes, [
            'configVersion' => $configVersion,
            'type' => 'object',
            'required' => ['stem'],
            'properties' => [
                'stem' => ['type' => 'string', 'minLength' => 1, 'x-grout' => ['field' => 'string', 'label' => 'q.stem']],
                'weight' => ['type' => 'number', 'x-grout' => ['field' => 'number', 'label' => 'q.weight']],
                'link' => ['type' => 'string', 'x-grout' => ['field' => 'url', 'label' => 'q.link']],
                'style' => ['type' => 'object', 'properties' => ['big' => ['type' => 'boolean', 'x-grout' => ['field' => 'boolean', 'label' => 'q.big']]], 'x-grout' => ['field' => 'group', 'label' => 'q.style']],
            ],
            ...$extra,
        ], $descriptor);
    }

    /** @param array<string, mixed>|null $schema */
    protected function installWidget(string $name, string $module, string $bytes, ?array $schema, array $descriptor = []): InstalledModule
    {
        $this->write($module, $bytes);
        if ($schema !== null) {
            $file = basename($module, '.js').'.schema.json';
            $this->write($file, json_encode(['$schema' => 'https://json-schema.org/draft/2020-12/schema', ...$schema], JSON_UNESCAPED_SLASHES));
            $descriptor['formSchema'] = $file;
        }

        return $this->installListed([self::descriptor($name, $module, $descriptor)])[0];
    }

    /** @return array<string, mixed> */
    protected function entry(InstalledModule $module, string $widgetId, mixed $config, ?int $configVersion = null): array
    {
        return [
            'widgetId' => $widgetId,
            'module' => app(ModuleReferences::class)->for($module),
            'configVersion' => $configVersion ?? $module->config_version ?? 1,
            'config' => $config,
        ];
    }

    /** @return array<string, mixed> */
    protected function ask(string $widgetId = 'q', mixed $config = ['stem' => 'Which gas?']): array
    {
        return $this->entry($this->question, $widgetId, $config);
    }

    /**
     * A stepper whose settings place exactly its slots, in order.
     *
     * @param  array<string, string>  $children  slot id => child widget id
     * @return array<string, mixed>
     */
    protected function stepper(string $widgetId, array $children, array $extra = []): array
    {
        $slots = [];
        foreach ($children as $slotId => $child) {
            $slots[] = ['slotId' => (string) $slotId, 'childWidgetId' => $child, 'label' => 'A step'];
        }

        return [
            ...$this->entry($this->steps, $widgetId, ['steps' => array_map(fn (array $slot) => ['slot' => $slot['slotId']], $slots)]),
            'slots' => $slots,
            'aggregationPolicy' => 'mean',
            'unattemptedChildPolicy' => 'count-as-zero',
            ...$extra,
        ];
    }

    /** @param list<mixed> $widgets */
    protected static function document(array $widgets, array $extra = []): string
    {
        return json_encode(['widgets' => $widgets, ...$extra], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    }
}
