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
    private const OTHER_RULES = ['propertyNames'];

    /** Rules that depend on everything else beside them, so they are judged with it and not alone. */
    private const UNEVALUATED = ['unevaluatedProperties', 'unevaluatedItems'];

    /** Keywords holding named subschemas, where a name is never a keyword. */
    private const MAPS = ['properties', '$defs', 'dependentSchemas'];

    /** Keywords holding data, where a `$ref` is a value and not a reference. */
    private const DATA = ['enum', 'const', 'default', 'examples'];

    /** Which of several failures at one place is said. Lower wins. */
    private const RANK = ['type' => 0, 'required' => 1, 'minItems' => 2, 'maxItems' => 3, 'rule' => 10, 'other' => 50, 'check' => 60];

    /** @var array<string, string>|null */
    private static ?array $sentences = null;

    /** @var list<array{pointer: string, rank: int, message: string, own: bool}> */
    private array $failures = [];

    /** @var array<string, true> pointers of custom fields holding an object or a list */
    private array $custom = [];

    /** @var array<string, true> every place the walk came to, in the order the schema presents them */
    private array $places = [];

    /** @var array<string, true> "object id, pointer" of each subschema applied, so a shape that refers to itself ends */
    private array $applied = [];

    private ?object $rehomed = null;

    /** @var array<string, Closure(mixed): bool> each rule, ready to ask about the next value */
    private array $asked = [];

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
        $this->places[$pointer] = true;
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
            $this->visit($this->target($schema->{'$ref'}), $value, $pointer);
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

        foreach (array_filter(self::UNEVALUATED, $has) as $rule) {
            $all = array_keys(self::entries($schema));
            $rest = array_values(array_diff($all, [$rule]));
            if (! $this->accepts($schema, $all, $value) && $this->accepts($schema, $rest, $value)) {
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
            $branch = $this->accepts($schema, ['if'], $value) ? 'then' : 'else';
            if ($has($branch)) {
                $this->visit($schema->{$branch}, $value, $pointer);
            }
        }
    }

    private function visitObject(object $schema, object $value, string $pointer): void
    {
        $properties = self::own($schema, 'properties');
        $properties = is_object($properties) ? $properties : new stdClass;
        $wanted = self::list(self::own($schema, 'required'));
        foreach (self::entries(self::own($schema, 'dependentRequired')) as $name => $needs) {
            if (property_exists($value, (string) $name)) {
                array_push($wanted, ...self::list($needs));
            }
        }
        foreach ($wanted as $name) {
            if (is_string($name) && ! property_exists($value, $name)) {
                $this->fail(Pointer::append($pointer, $name), self::RANK['required'], self::sentence('required'));
            }
        }
        foreach (self::entries($properties) as $name => $subschema) {
            $this->places[Pointer::append($pointer, $name)] = true;
            if (property_exists($value, (string) $name)) {
                $this->visit($subschema, $value->{$name}, Pointer::append($pointer, $name));
            }
        }
        if (property_exists($schema, 'additionalProperties')) {
            foreach (self::entries($value) as $name => $held) {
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
        foreach (self::entries(self::own($schema, 'dependentSchemas')) as $name => $subschema) {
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
     * Whether a value satisfies these keywords of a subschema, and nothing else of it. Each rule is
     * prepared once: a list asks the same one of every item.
     *
     * @param  list<string|int>  $keywords
     */
    private function accepts(object $schema, array $keywords, mixed $value): bool
    {
        $key = spl_object_id($schema).' '.implode(' ', $keywords);

        return ($this->asked[$key] ??= $this->check->prepare($this->alone($schema, $keywords)))($value);
    }

    /** @param  list<string|int>  $keywords */
    private function alone(object $schema, array $keywords): object
    {
        $alone = new stdClass;
        foreach ($keywords as $keyword) {
            if ($keyword === 'if' && count($keywords) === 1) {
                $alone->allOf = [$schema->if];
            } else {
                $alone->{$keyword} = $schema->{$keyword};
            }
        }
        if (! str_contains((string) json_encode($alone), '"$ref"')) {
            return self::bare($alone, '#');
        }
        // A reference inside the rule still has to land, so the whole document comes along under a
        // name of its own, with every reference pointed at it there.
        $alone = self::bare($alone, '#/$defs/root');
        $alone->{'$defs'} = (object) ['root' => $this->rehomed ??= self::bare($this->root, '#/$defs/root')];

        return $alone;
    }

    /** The subschema a same-document `$ref` names, `false` included, or null. */
    private function target(mixed $ref): mixed
    {
        if (! is_string($ref) || ! str_starts_with($ref, '#')) {
            return null;
        }
        $node = $this->root;
        foreach (Pointer::tokens(rawurldecode(substr($ref, 1))) as $token) {
            $node = is_array($node) ? ($node[$token] ?? null) : self::own($node, $token);
        }

        return $node;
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
            $this->fail($pointer, $rank, trim($text) === '' ? $key : $text, own: true);

            return;
        }
        $this->fail($pointer, $rank, self::ruleSentence($rule, $schema->{$rule}));
    }

    private function fail(string $pointer, int $rank, string $message, bool $own = false): void
    {
        $this->failures[] = ['pointer' => $pointer, 'rank' => $rank, 'message' => $message, 'own' => $own];
    }

    /** @return list<SettingsProblem> the best failure at each pointer, in the order the places come, then any place not among them */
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

        $ordered = array_intersect_key($this->places, $best) + $best;

        return array_map(fn (int|string $pointer) => new SettingsProblem((string) $pointer, $best[$pointer]['message']), array_keys($ordered));
    }

    /** The host's sentence for a rule, by what the rule asks for. */
    private static function ruleSentence(string $rule, mixed $asked): string
    {
        if ($rule === 'format') {
            return self::sentence(is_string($asked) ? "format.{$asked}" : 'other');
        }
        $one = ($asked === 1 || $asked === 1.0) && isset(self::sentences()["{$rule}.one"]);

        return self::sentence($one ? "{$rule}.one" : $rule, is_int($asked) || is_float($asked) ? ['n' => self::number($asked)] : []);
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

    /**
     * A copy of a schema with the annotations and its own `$id` left out, so that only the JSON Schema
     * rules are asked about, and with every same-document reference moved under `$home`.
     */
    private static function bare(mixed $schema, string $home): mixed
    {
        if (is_array($schema)) {
            return array_map(fn ($branch) => self::bare($branch, $home), $schema);
        }
        if (! is_object($schema)) {
            return $schema;
        }
        $copy = new stdClass;
        foreach (get_object_vars($schema) as $keyword => $held) {
            $keyword = (string) $keyword;
            if ($keyword === 'x-grout' || $keyword === '$id') {
                continue;
            }
            if ($keyword === '$ref' && is_string($held) && str_starts_with($held, '#')) {
                $copy->{$keyword} = $home.substr($held, 1);
            } elseif (in_array($keyword, self::DATA, true)) {
                $copy->{$keyword} = $held;
            } elseif (in_array($keyword, self::MAPS, true) && is_object($held)) {
                $copy->{$keyword} = (object) array_map(fn ($subschema) => self::bare($subschema, $home), get_object_vars($held));
            } else {
                $copy->{$keyword} = self::bare($held, $home);
            }
        }

        return $copy;
    }

    /**
     * An object's members in the order JavaScript lists them: names that are array indexes first, in
     * number order, then the rest as written. Without this the two would list problems differently.
     *
     * @return array<array-key, mixed>
     */
    private static function entries(mixed $object): array
    {
        if (! is_object($object)) {
            return [];
        }
        $members = get_object_vars($object);
        $indexes = array_filter($members, fn ($name) => is_int($name) && $name >= 0 && $name < 4294967295, ARRAY_FILTER_USE_KEY);
        ksort($indexes);

        return $indexes + $members;
    }

    /** A number as JavaScript writes it: in full from 0.000001 up to 21 digits, with an exponent beyond. */
    private static function number(int|float $number): string
    {
        $text = (string) json_encode($number);
        if (preg_match('/^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/', $text, $m) !== 1) {
            return $text;
        }
        [, $sign, $first, $rest] = $m;
        $exponent = (int) $m[4];
        $digits = rtrim($first.$rest, '0');
        if ($exponent >= 21 || $exponent < -6) {
            $fraction = substr($digits, 1);

            return $sign.$digits[0].($fraction === '' ? '' : ".{$fraction}").'e'.($exponent > 0 ? '+' : '').$exponent;
        }
        if ($exponent < 0) {
            return $sign.'0.'.str_repeat('0', -$exponent - 1).$digits;
        }
        $whole = $exponent + 1;

        return $sign.(strlen($digits) <= $whole ? str_pad($digits, $whole, '0') : substr($digits, 0, $whole).'.'.substr($digits, $whole));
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
