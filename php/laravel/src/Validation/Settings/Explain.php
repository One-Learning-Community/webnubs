<?php

namespace WebNubs\Laravel\Validation\Settings;

use Closure;
use stdClass;
use WebNubs\Laravel\Support\Pointer;
use WebNubs\Laravel\Validation\FormSchema\Vocabulary;

/**
 * What to tell an author about settings SettingsCheck refuses: one plain sentence for each thing that
 * is wrong, at the place it is wrong.
 *
 * The port of `explain` in `@webnubs/content-validate`'s `src/explain.js`, where the reasons are
 * written down. In short: two validators report different errors for the same value, so neither list
 * is read. This walks the form schema beside the value and asks the validator about one rule at a
 * time. The sentence is the widget's, when `x-grout.messages` beside the rule names one (FORM-067),
 * and otherwise the host's, from `resources/messages/en.json`. The two implementations are held
 * together by one file of expected sentences.
 *
 * For authoring only. The render path never constructs it.
 */
final class Explain
{
    /** Rules no widget can word and that have no sentence of their own. */
    private const OTHER_RULES = ['propertyNames', 'dependentRequired'];

    /** Which of several failures at one place is said. Lower wins. */
    private const RANK = ['type' => 0, 'required' => 1, 'minItems' => 2, 'maxItems' => 3, 'rule' => 10, 'other' => 50, 'check' => 60];

    /** @var array<string, string>|null */
    private static ?array $sentences = null;

    /** @var list<array{pointer: string, rank: int, message: string, own: bool}> */
    private array $failures = [];

    /** @var array<string, true> pointers of custom fields holding an object or a list */
    private array $custom = [];

    /** @var array<string, true> "object id, pointer" of each subschema applied, so a shape that refers to itself ends */
    private array $applied = [];

    private ?object $rehomed = null;

    /** @param  (Closure(string): string)|null  $resolve */
    private function __construct(
        private readonly SettingsCheck $check,
        private readonly object $root,
        private readonly ?Closure $resolve,
    ) {}

    /**
     * @param  (Closure(string): string)|null  $resolve  the widget catalog's resolver; without it a widget's sentence shows as its key
     * @return list<SettingsProblem> at most one per pointer, in the order the schema presents them; empty exactly when SettingsCheck accepts the value
     */
    public static function explain(mixed $value, object $schema, ?object $metadata = null, ?Closure $resolve = null): array
    {
        $check = new SettingsCheck;
        $verdict = $check->check($value, $schema, $metadata);
        if ($verdict->valid) {
            return [];
        }

        $walk = new self($check, $schema, $resolve);
        $walk->visit($schema, $value, '');
        foreach ($verdict->errors as $error) {
            if ($error->check !== null) {
                $walk->fail($error->pointer, self::RANK['check'], $error->message);
            }
        }

        return $walk->said() ?: [new SettingsProblem('', self::sentence('other'))];
    }

    /** Apply one subschema to one value: its own rules first, then everything it leads to. */
    private function visit(mixed $schema, mixed $value, string $pointer): void
    {
        if ($schema === false) {
            $this->fail($pointer, self::RANK['other'], self::sentence('other'));
        }
        if (! is_object($schema)) {
            return;
        }
        $key = spl_object_id($schema)." {$pointer}";
        if (isset($this->applied[$key])) {
            return;
        }
        $this->applied[$key] = true;

        $has = fn (string $k) => property_exists($schema, $k);
        if (self::own(self::own($schema, 'x-grout'), 'field') === 'custom' && (is_object($value) || is_array($value))) {
            $this->custom[$pointer] = true;
        }

        if ($has('$ref')) {
            $this->visit(FieldWalk::resolve($this->root, $schema->{'$ref'}), $value, $pointer);
        }

        if ($has('type') && ! $this->accepts($schema, ['type'], $value)) {
            $whole = (is_int($value) || is_float($value)) && in_array('integer', (array) $schema->type, true);
            $this->fail($pointer, self::RANK['type'], self::sentence($whole ? 'integer' : 'type'));

            return;
        }

        foreach (Vocabulary::MESSAGE_RULES as $rule) {
            $keywords = $rule === 'contains' ? ['contains', 'minContains', 'maxContains'] : [$rule];
            if ($has($rule) && ! $this->accepts($schema, array_values(array_filter($keywords, $has)), $value)) {
                $this->failRule($rule, $schema, $value, $pointer);
            }
        }
        foreach (self::OTHER_RULES as $rule) {
            if ($has($rule) && ! $this->accepts($schema, [$rule], $value)) {
                $this->fail($pointer, self::RANK['other'], self::sentence('other'));
            }
        }

        if (is_object($value)) {
            $this->visitObject($schema, $value, $pointer);
        }
        if (is_array($value)) {
            $this->visitList($schema, $value, $pointer);
        }

        foreach (self::list(self::own($schema, 'allOf')) as $branch) {
            $this->visit($branch, $value, $pointer);
        }
        if ($has('if')) {
            $branch = $this->accepts((object) ['allOf' => [$schema->if]], ['allOf'], $value) ? 'then' : 'else';
            if ($has($branch)) {
                $this->visit($schema->{$branch}, $value, $pointer);
            }
        }
    }

    private function visitObject(object $schema, object $value, string $pointer): void
    {
        $properties = self::own($schema, 'properties');
        $properties = is_object($properties) ? $properties : new stdClass;
        foreach (self::list(self::own($schema, 'required')) as $name) {
            if (is_string($name) && ! property_exists($value, $name)) {
                $this->fail(Pointer::append($pointer, $name), self::RANK['required'], self::sentence('required'));
            }
        }
        foreach (get_object_vars($properties) as $name => $subschema) {
            if (property_exists($value, (string) $name)) {
                $this->visit($subschema, $value->{$name}, Pointer::append($pointer, $name));
            }
        }
        if (property_exists($schema, 'additionalProperties')) {
            foreach (get_object_vars($value) as $name => $held) {
                if (property_exists($properties, (string) $name)) {
                    continue;
                }
                if ($schema->additionalProperties === false) {
                    $this->fail(Pointer::append($pointer, $name), self::RANK['other'], self::sentence('undeclared', ['name' => (string) $name]));
                } else {
                    $this->visit($schema->additionalProperties, $held, Pointer::append($pointer, $name));
                }
            }
        }
        $dependent = self::own($schema, 'dependentSchemas');
        foreach (is_object($dependent) ? get_object_vars($dependent) : [] as $name => $subschema) {
            if (property_exists($value, (string) $name)) {
                $this->visit($subschema, $value, $pointer);
            }
        }
    }

    /** @param  list<mixed>  $value */
    private function visitList(object $schema, array $value, string $pointer): void
    {
        $places = self::list(self::own($schema, 'prefixItems'));
        foreach ($value as $index => $item) {
            $this->visit($index < count($places) ? $places[$index] : self::own($schema, 'items'), $item, Pointer::append($pointer, $index));
        }
    }

    /**
     * Whether a value satisfies these keywords of a subschema, and nothing else of it.
     *
     * @param  list<string>  $keywords
     */
    private function accepts(object $schema, array $keywords, mixed $value): bool
    {
        $alone = new stdClass;
        foreach ($keywords as $keyword) {
            $alone->{$keyword} = $schema->{$keyword};
        }
        // A reference inside the rule still has to land, so the whole document comes along under a
        // name of its own, with every reference pointed at it there.
        if (str_contains((string) json_encode($alone), '"$ref"')) {
            $alone = self::rehome($alone);
            $alone->{'$defs'} = (object) ['root' => $this->rehomed ??= self::rehome($this->root)];
        }

        return $this->check->check($value, $alone)->valid;
    }

    private function failRule(string $rule, object $schema, mixed $value, string $pointer): void
    {
        // An empty box is an empty box, whatever length the rule asks for.
        if ($rule === 'minLength' && $value === '') {
            $this->fail($pointer, self::RANK['required'], self::sentence('required'));

            return;
        }
        $rank = self::RANK[$rule] ?? self::RANK['rule'] + (int) array_search($rule, Vocabulary::MESSAGE_RULES, true);
        $key = self::own(self::own(self::own($schema, 'x-grout'), 'messages'), $rule);
        if (is_string($key) && $key !== '') {
            $text = $this->resolve === null ? $key : ($this->resolve)($key);
            $this->fail($pointer, $rank, $text === '' ? $key : $text, own: true);

            return;
        }
        $this->fail($pointer, $rank, self::ruleSentence($rule, $schema->{$rule}));
    }

    private function fail(string $pointer, int $rank, string $message, bool $own = false): void
    {
        $this->failures[] = ['pointer' => $pointer, 'rank' => $rank, 'message' => $message, 'own' => $own];
    }

    /** @return list<SettingsProblem> the best failure at each pointer, in the order the pointers were first met */
    private function said(): array
    {
        $best = [];
        foreach ($this->failures as $failure) {
            // A failure inside a custom field is the custom field's: its control drew the author
            // something other than the settings underneath, so their names and limits would mean nothing.
            foreach (array_keys($this->custom) as $pointer) {
                $pointer = (string) $pointer;
                if (($failure['pointer'] === $pointer && ! $failure['own']) || str_starts_with($failure['pointer'], "{$pointer}/")) {
                    $failure = ['pointer' => $pointer, 'rank' => self::RANK['other'], 'message' => self::sentence('other'), 'own' => false];
                    break;
                }
            }
            $held = $best[$failure['pointer']] ?? null;
            if ($held === null || $failure['rank'] < $held['rank']) {
                $best[$failure['pointer']] = $failure;
            }
        }

        return array_values(array_map(fn (array $failure) => new SettingsProblem($failure['pointer'], $failure['message']), $best));
    }

    /** The host's sentence for a rule, by what the rule asks for. */
    private static function ruleSentence(string $rule, mixed $asked): string
    {
        if ($rule === 'format') {
            return self::sentence(is_string($asked) ? "format.{$asked}" : 'other');
        }
        $one = ($asked === 1 || $asked === 1.0) && isset(self::sentences()["{$rule}.one"]);

        return self::sentence($one ? "{$rule}.one" : $rule, is_int($asked) || is_float($asked) ? ['n' => (string) json_encode($asked)] : []);
    }

    /** @param  array<string, string>  $values */
    private static function sentence(string $key, array $values = []): string
    {
        $sentences = self::sentences();
        $fill = [];
        foreach ($values as $name => $value) {
            $fill["{{$name}}"] = $value;
        }

        return strtr($sentences[$key] ?? $sentences['other'], $fill);
    }

    /** @return array<string, string> */
    private static function sentences(): array
    {
        return self::$sentences ??= json_decode((string) file_get_contents(dirname(__DIR__, 3).'/resources/messages/en.json'), true, 4, JSON_THROW_ON_ERROR);
    }

    /** A copy of a schema whose same-document references point under `#/$defs/root`. */
    private static function rehome(mixed $node): mixed
    {
        if (is_array($node)) {
            return array_map(self::rehome(...), $node);
        }
        if (! is_object($node)) {
            return $node;
        }
        $copy = new stdClass;
        foreach (get_object_vars($node) as $key => $value) {
            $copy->{$key} = $key === '$ref' && is_string($value) && str_starts_with($value, '#')
                ? '#/$defs/root'.substr($value, 1)
                : self::rehome($value);
        }

        return $copy;
    }

    private static function own(mixed $source, string $key): mixed
    {
        return is_object($source) && property_exists($source, $key) ? $source->{$key} : null;
    }

    /** @return list<mixed> */
    private static function list(mixed $value): array
    {
        return is_array($value) ? array_values($value) : [];
    }
}
