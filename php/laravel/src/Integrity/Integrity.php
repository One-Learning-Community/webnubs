<?php

namespace WebNubs\Laravel\Integrity;

use Stringable;

/**
 * A content hash. It is read from either spelling in use, "<algorithm>-<hex digest>" (the manifest
 * and the viewer) or "<algorithm>-<base64 digest>" (npm and subresource integrity), and held as hex.
 *
 * The two spellings are told apart by digest length, which differs for every algorithm: sha256 is
 * 64 hex characters or 44 base64, sha384 is 96 or 64, sha512 is 128 or 88. Any other length is
 * malformed.
 */
final readonly class Integrity implements Stringable
{
    public function __construct(
        public HashAlgorithm $algorithm,
        public string $digest,
    ) {}

    /**
     * @throws MalformedIntegrity
     * @throws UnsupportedHashAlgorithm INTEGRITY-003: refuse, never shrug
     */
    public static function parse(string $value): self
    {
        $parts = explode('-', $value, 2);

        if (count($parts) !== 2) {
            throw new MalformedIntegrity("\"{$value}\" names no algorithm; expected \"<algorithm>-<digest>\".");
        }

        [$name, $digest] = $parts;
        $algorithm = HashAlgorithm::tryFrom($name) ?? throw new UnsupportedHashAlgorithm($name);
        $bytes = $algorithm->digestBytes();
        $length = strlen($digest);

        if ($length === $bytes * 2) {
            if (preg_match('/^[0-9a-fA-F]+$/', $digest) !== 1) {
                throw new MalformedIntegrity("\"{$value}\" carries a non-hex digest.");
            }

            return new self($algorithm, strtolower($digest));
        }

        if ($length === (int) (4 * ceil($bytes / 3))) {
            $raw = base64_decode($digest, true);

            if ($raw === false || strlen($raw) !== $bytes) {
                throw new MalformedIntegrity("\"{$value}\" carries a digest that is not valid base64.");
            }

            return new self($algorithm, bin2hex($raw));
        }

        throw new MalformedIntegrity(
            "\"{$value}\" carries a digest of {$length} characters; {$algorithm->value} is "
            .($bytes * 2).' hex or '.(int) (4 * ceil($bytes / 3)).' base64 characters.'
        );
    }

    public static function ofBytes(string $bytes, HashAlgorithm $algorithm = HashAlgorithm::Sha256): self
    {
        return new self($algorithm, hash($algorithm->value, $bytes));
    }

    public static function ofFile(string $file, HashAlgorithm $algorithm = HashAlgorithm::Sha256): self
    {
        $digest = @hash_file($algorithm->value, $file);

        if ($digest === false) {
            throw new \RuntimeException("Could not read \"{$file}\" to hash it.");
        }

        return new self($algorithm, $digest);
    }

    /** Hash the bytes with this integrity's own algorithm and compare in constant time. */
    public function matchesBytes(string $bytes): bool
    {
        return hash_equals($this->digest, self::ofBytes($bytes, $this->algorithm)->digest);
    }

    /** Hash the file with this integrity's own algorithm and compare in constant time. */
    public function matchesFile(string $file): bool
    {
        return hash_equals($this->digest, self::ofFile($file, $this->algorithm)->digest);
    }

    /** The subresource-integrity spelling: "<algorithm>-<base64 digest>". */
    public function toSri(): string
    {
        return $this->algorithm->value.'-'.base64_encode(hex2bin($this->digest));
    }

    public function __toString(): string
    {
        return "{$this->algorithm->value}-{$this->digest}";
    }
}
