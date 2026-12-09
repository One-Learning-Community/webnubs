<?php

namespace App\Grout\Integrity;

use RuntimeException;
use Stringable;

/**
 * A content hash in "<algorithm>-<hex digest>" form, as the manifest and
 * the viewer both spell it.
 */
final readonly class Integrity implements Stringable
{
    public function __construct(
        public HashAlgorithm $algorithm,
        public string $digest,
    ) {}

    /**
     * @throws MalformedIntegrity
     * @throws UnsupportedHashAlgorithm INTEGRITY-003 — refuse, never shrug
     */
    public static function parse(string $value): self
    {
        $parts = explode('-', $value, 2);

        if (count($parts) !== 2) {
            throw new MalformedIntegrity("\"{$value}\" names no algorithm; expected \"<algorithm>-<hex digest>\".");
        }

        [$name, $digest] = $parts;
        $algorithm = HashAlgorithm::tryFrom($name) ?? throw new UnsupportedHashAlgorithm($name);
        $digest = strtolower($digest);

        if (preg_match('/^[0-9a-f]+$/', $digest) !== 1) {
            throw new MalformedIntegrity("\"{$value}\" carries a non-hex digest.");
        }

        return new self($algorithm, $digest);
    }

    public static function ofFile(string $file, HashAlgorithm $algorithm = HashAlgorithm::Sha256): self
    {
        $digest = hash_file($algorithm->value, $file);

        if ($digest === false) {
            throw new RuntimeException("Could not read \"{$file}\" to hash it.");
        }

        return new self($algorithm, $digest);
    }

    /** Hash the file with this integrity's own algorithm and compare in constant time. */
    public function matchesFile(string $file): bool
    {
        return hash_equals($this->digest, self::ofFile($file, $this->algorithm)->digest);
    }

    public function __toString(): string
    {
        return "{$this->algorithm->value}-{$this->digest}";
    }
}
