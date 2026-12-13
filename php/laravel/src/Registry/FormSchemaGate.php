<?php

namespace WebNubs\Laravel\Registry;

use WebNubs\Laravel\Validation\FormSchema\FormSchemaCheck;
use WebNubs\Laravel\Validation\FormSchema\FormSchemaProblem;

/**
 * The install gate for form schemas (FORM-004, FORM-005, FORM-019, FORM-020, FORM-021, FORM-041,
 * FORM-045, FORM-048, FORM-051): webnubs/laravel's FormSchemaCheck, one verdict per
 * form-schema.json, and an install refused when any is refused. This class formats the refusal;
 * the rules are the package's, held to spec/cases/form-schema/.
 */
readonly class FormSchemaGate
{
    public function __construct(private FormSchemaCheck $check) {}

    /**
     * @param  list<array{file: string, module: string, text: string}>  $items  one per form-schema.json:
     *                                                                          its source path, its module's path, its exact bytes
     * @return list<array{ok: bool, configVersion: ?int, problems: list<array{rule: string, path: string, message: string}>}>
     *
     * @throws InstallRefused when any document is refused
     */
    public function check(array $items): array
    {
        if ($items === []) {
            return [];
        }

        $verdicts = $this->run($items);

        $lines = [];
        foreach ($verdicts as $i => $verdict) {
            foreach ($verdict['problems'] as $problem) {
                $lines[] = InstallRefused::line($items[$i]['file'], $items[$i]['module'], $problem['rule'], $problem['path'], $problem['message']);
            }
        }

        if ($lines !== []) {
            $refused = count(array_filter($verdicts, fn (array $v) => ! $v['ok']));
            throw InstallRefused::withLines(
                "The form schema install gate refused {$refused} of ".count($items).' form schema(s) '
                .'(FORM-004, FORM-005, FORM-019, FORM-020, FORM-041, FORM-045, FORM-048, FORM-051):',
                $lines,
            );
        }

        return $verdicts;
    }

    /**
     * @param  list<array{file: string, module: string, text: string}>  $items
     * @return list<array{ok: bool, configVersion: ?int, problems: list<array{rule: string, path: string, message: string}>}>
     */
    protected function run(array $items): array
    {
        return array_map(function (array $item): array {
            $verdict = $this->check->check($item['text']);

            return [
                'ok' => $verdict->ok,
                'configVersion' => $verdict->configVersion,
                'problems' => array_map(fn (FormSchemaProblem $p) => ['rule' => $p->rule, 'path' => $p->pointer, 'message' => $p->message], $verdict->problems),
            ];
        }, $items);
    }
}
