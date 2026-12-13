<?php

namespace WebNubs\Laravel\Validation\Settings;

use Opis\JsonSchema\Resolvers\FormatResolver;

/**
 * The six `format` names of `11-form-schema.md` §8.1, each judged by the definition given there
 * (FORM-049), and no others: a name outside the set resolves to nothing, so the JSON Schema
 * library skips it, as the browser's validator does. (The settings check reports such a name
 * at the field itself; see FieldWalk.)
 *
 * The patterns are built from the same parts, in the same order, as `FORMAT_PATTERNS` in
 * `@webnubs/content-validate`'s `src/formats.js`. They are ASCII-only and read the same in PCRE
 * and in JavaScript; `spec/cases/settings/format.json` is what holds the two to one verdict.
 */
final class Formats extends FormatResolver
{
    public const NAMES = ['date', 'time', 'date-time', 'email', 'uri', 'uuid'];

    /** @var array<string, string>|null */
    private static ?array $patterns = null;

    public function __construct()
    {
        $this->formats = ['string' => []];
        foreach (self::NAMES as $name) {
            $this->formats['string'][$name] = static fn (string $value): bool => self::check($name, $value);
        }
    }

    /** @return array<string, string> name => unanchored pattern source */
    public static function patterns(): array
    {
        if (self::$patterns !== null) {
            return self::$patterns;
        }

        $digit = '[0-9]';
        $hex = '[0-9A-Fa-f]';
        $pct = "%{$hex}{2}";
        $decOctet = "(?:25[0-5]|2[0-4]{$digit}|1{$digit}{2}|[1-9]?{$digit})";
        $ipv4 = "{$decOctet}(?:\\.{$decOctet}){3}";
        $h16 = "{$hex}{1,4}";
        $ls32 = "(?:{$h16}:{$h16}|{$ipv4})";
        $ipv6 = implode('|', array_map(fn (string $a) => "(?:{$a})", [
            "(?:{$h16}:){6}{$ls32}",
            "::(?:{$h16}:){5}{$ls32}",
            "(?:{$h16})?::(?:{$h16}:){4}{$ls32}",
            "(?:(?:{$h16}:){0,1}{$h16})?::(?:{$h16}:){3}{$ls32}",
            "(?:(?:{$h16}:){0,2}{$h16})?::(?:{$h16}:){2}{$ls32}",
            "(?:(?:{$h16}:){0,3}{$h16})?::{$h16}:{$ls32}",
            "(?:(?:{$h16}:){0,4}{$h16})?::{$ls32}",
            "(?:(?:{$h16}:){0,5}{$h16})?::{$h16}",
            "(?:(?:{$h16}:){0,6}{$h16})?::",
        ]));
        $ipvFuture = "[vV]{$hex}+\\.[A-Za-z0-9\\-._~!$&'()*+,;=:]+";
        $pchar = "(?:[A-Za-z0-9\\-._~!$&'()*+,;=:@]|{$pct})";
        $authority = "(?:(?:[A-Za-z0-9\\-._~!$&'()*+,;=:]|{$pct})*@)?"
            ."(?:\\[(?:{$ipv6}|{$ipvFuture})\\]|{$ipv4}|(?:[A-Za-z0-9\\-._~!$&'()*+,;=]|{$pct})*)"
            ."(?::{$digit}*)?";
        $hierPart = "(?://{$authority}(?:/{$pchar}*)*"
            ."|/(?:{$pchar}+(?:/{$pchar}*)*)?"
            ."|{$pchar}+(?:/{$pchar}*)*"
            .'|)';
        $fullDate = "({$digit}{4})-({$digit}{2})-({$digit}{2})";
        $fullTime = "(?:[01]{$digit}|2[0-3]):[0-5]{$digit}:(?:[0-5]{$digit}|60)(?:\\.{$digit}+)?"
            ."(?:[Zz]|[+-](?:[01]{$digit}|2[0-3]):[0-5]{$digit})";
        $atext = "[A-Za-z0-9!#$%&'*+\\-/=?^_`{|}~]";
        $subDomain = '[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?';

        return self::$patterns = [
            'date' => $fullDate,
            'time' => $fullTime,
            'date-time' => "{$fullDate}[Tt]{$fullTime}",
            'email' => "{$atext}+(?:\\.{$atext}+)*@{$subDomain}(?:\\.{$subDomain})*",
            'uri' => "[A-Za-z][A-Za-z0-9+\\-.]*:{$hierPart}(?:\\?(?:{$pchar}|[/?])*)?(?:#(?:{$pchar}|[/?])*)?",
            'uuid' => "{$hex}{8}-{$hex}{4}-{$hex}{4}-{$hex}{4}-{$hex}{12}",
        ];
    }

    /** Whether `$value` conforms to the format `$name` (one of NAMES). */
    public static function check(string $name, string $value): bool
    {
        // `"` delimits: it is the one printable ASCII character none of the patterns uses.
        // `D` makes `$` match only at the very end, as it does in JavaScript.
        if (preg_match('"^(?:'.self::patterns()[$name].')$"D', $value, $m) !== 1) {
            return false;
        }

        if ($name === 'date' || $name === 'date-time') {
            return self::dayExists((int) $m[1], (int) $m[2], (int) $m[3]);
        }

        return true;
    }

    /** RFC 3339 §5.7: the day exists in its month, and February 29th only in a leap year. */
    private static function dayExists(int $year, int $month, int $day): bool
    {
        if ($month < 1 || $month > 12 || $day < 1) {
            return false;
        }
        $leap = ($year % 4 === 0 && $year % 100 !== 0) || $year % 400 === 0;
        $last = [31, $leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][$month - 1];

        return $day <= $last;
    }
}
