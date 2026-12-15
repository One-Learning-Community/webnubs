<?php

namespace WebNubs\Laravel\Registry\Remote;

use Stringable;

/**
 * A package name and what to fetch of it: `name`, `name@1.2.3` or `name@latest`. It is checked
 * against npm's own grammar before any part of it can reach a URL, so a spec cannot name a path.
 * A range such as `^1.2.3` is not a spec: an install names one version.
 */
final readonly class PackageSpec implements Stringable
{
    private const NAME = '/^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/D';

    private const VERSION = '/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/D';

    private const TAG = '/^[A-Za-z][A-Za-z0-9._-]*$/D';

    private const MAX_NAME = 214;

    public function __construct(public string $name, public string $selector) {}

    /** @throws RegistryRefused */
    public static function parse(string $spec): self
    {
        if ($spec === '') {
            throw new RegistryRefused('A package spec is empty. Give a package name, such as @acme/widget or @acme/widget@1.2.3.');
        }

        // The scope's own "@" is the first character; a version or tag follows the next one.
        $at = strpos($spec, '@', 1);
        $name = $at === false ? $spec : substr($spec, 0, $at);
        $selector = $at === false ? 'latest' : substr($spec, $at + 1);

        if (strlen($name) > self::MAX_NAME || preg_match(self::NAME, $name) !== 1) {
            throw new RegistryRefused('"'.self::shown($name).'" is not a package name npm would accept.');
        }
        if (preg_match(self::VERSION, $selector) !== 1 && preg_match(self::TAG, $selector) !== 1) {
            throw new RegistryRefused('"'.self::shown($selector).'" is neither a version (1.2.3) nor a tag (latest). A range is not accepted: name one version.');
        }

        return new self($name, $selector);
    }

    /** The scope with its "@", or null for an unscoped name. */
    public function scope(): ?string
    {
        return str_starts_with($this->name, '@') ? strstr($this->name, '/', true) : null;
    }

    /** The name as it goes in a registry URL: the slash of a scoped name is encoded. */
    public function encodedName(): string
    {
        return str_replace('/', '%2F', $this->name);
    }

    public function isExactVersion(): bool
    {
        return preg_match(self::VERSION, $this->selector) === 1;
    }

    public function __toString(): string
    {
        return "{$this->name}@{$this->selector}";
    }

    private static function shown(string $value): string
    {
        return addcslashes(substr($value, 0, 100), "\0..\37");
    }
}
