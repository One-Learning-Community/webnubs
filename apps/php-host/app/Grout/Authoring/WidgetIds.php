<?php

namespace App\Grout\Authoring;

use Closure;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Identifiers the author pages mint (a new content's id and its root widget's), and the policy an author-supplied one must meet
 * (quick task 260928-g4h, L2, R10, R11).
 *
 * A generated id is a slug of something a person wrote (a widget's name, a slot's label, a
 * content title), cut to 40 characters, then `-` and a four-character suffix whose first
 * character is a letter: `seconds-per-day-7k2q`. Legible, so an author and an operator can
 * tell entries apart; stable, because nothing ever re-derives it; and never positional
 * (ENVELOPE-008), because the suffix starts with a letter and so never matches positional().
 *
 * The suffix source is injected, so a test can force collisions.
 */
class WidgetIds
{
    /** The longest slug kept before the suffix. */
    private const SLUG_LENGTH = 40;

    /** How many candidates fresh() tries before it gives up. */
    private const ATTEMPTS = 16;

    /** The longest author-supplied id accepted (R10). */
    public const MAX_LENGTH = 100;

    /**
     * R11's closed word list. An id that is one of these, then at most one separator, then
     * digits, reads as a position ("widget-2", "q1", "Item_0"), so it is refused.
     */
    private const POSITIONAL = '/\A(?:\d+|(?:widget|entry|item|element|position|pos|index|idx|step|slot|part|question|q|no|number|n)[-_. ]?\d+)\z/i';

    /** C0 and C1 controls, and the two Unicode line and paragraph separators. */
    private const CONTROL = '/[\x{0000}-\x{001F}\x{007F}-\x{009F}\x{2028}\x{2029}]/u';

    /** @var Closure(): string */
    private Closure $suffix;

    /** @param  (Closure(): string)|null  $suffix  the four-character suffix source */
    public function __construct(?Closure $suffix = null)
    {
        $this->suffix = $suffix ?? static function (): string {
            $letters = 'abcdefghijklmnopqrstuvwxyz';
            $alphanumerics = $letters.'0123456789';
            $out = $letters[random_int(0, 25)];
            for ($i = 0; $i < 3; $i++) {
                $out .= $alphanumerics[random_int(0, 35)];
            }

            return $out;
        };
    }

    /**
     * A fresh id: the slug of $source (or $fallback when that slug is empty), a dash and a
     * suffix. Retried while $taken answers true or the candidate reads as positional.
     *
     * @param  Closure(string): bool  $taken
     *
     * @throws RuntimeException no free id after ATTEMPTS candidates
     */
    public function fresh(string $source, string $fallback, Closure $taken): string
    {
        $slug = trim(substr(Str::slug($source), 0, self::SLUG_LENGTH), '-');
        if ($slug === '') {
            $slug = $fallback;
        }

        for ($i = 0; $i < self::ATTEMPTS; $i++) {
            $candidate = $slug.'-'.($this->suffix)();
            if (! $taken($candidate) && ! self::positional($candidate)) {
                return $candidate;
            }
        }

        throw new RuntimeException("No free identifier for \"{$slug}\" after ".self::ATTEMPTS.' attempts.');
    }

    /**
     * ENVELOPE-008 as a pattern (R11). The rule "never derived from position" is undecidable
     * in general; this refuses the ids that plainly read as one: digits alone, or a word from
     * a closed list followed by at most one separator and digits, case-insensitively.
     */
    public static function positional(string $id): bool
    {
        return preg_match(self::POSITIONAL, $id) === 1;
    }

    /**
     * Why an author-supplied id is refused on its own terms, or null (R10). Whether it is
     * already taken or retired is the composer's question, because only it knows the content.
     *
     * @return array{rule: string, message: string}|null
     */
    public static function problem(string $id): ?array
    {
        if ($id === '') {
            return ['rule' => 'ENVELOPE-007', 'message' => 'A widgetId must be a non-empty string (ENVELOPE-007). Nothing was changed.'];
        }
        if ($id === '.' || $id === '..') {
            return ['rule' => 'host:id-policy', 'message' => "\"{$id}\" cannot be used as a widgetId: it cannot be addressed in a URL path. Nothing was changed."];
        }
        if (mb_strlen($id) > self::MAX_LENGTH) {
            return ['rule' => 'host:id-policy', 'message' => 'A widgetId on this host is at most '.self::MAX_LENGTH.' characters. Nothing was changed.'];
        }
        if (preg_match(self::CONTROL, $id) !== 0) {
            return ['rule' => 'host:id-policy', 'message' => 'A widgetId on this host may not contain a control character or a Unicode line or paragraph separator. Nothing was changed.'];
        }
        if (preg_match('/\A\s|\s\z/u', $id) === 1) {
            return ['rule' => 'host:id-policy', 'message' => 'A widgetId on this host may not begin or end with whitespace: ids are compared exactly, so an invisible space makes a second id. Nothing was changed.'];
        }
        if (self::positional($id)) {
            return ['rule' => 'ENVELOPE-008', 'message' => "\"{$id}\" reads as a position, and ENVELOPE-008 forbids deriving a widgetId from one: "
                .'reordering would then leave an id that lies about where the widget is. Choose a name for what the widget asks. Nothing was changed.'];
        }

        return null;
    }
}
