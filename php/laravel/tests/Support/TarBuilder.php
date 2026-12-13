<?php

namespace Tests\Support;

use InvalidArgumentException;

/**
 * Builds ustar archives by hand, so a test can make any archive, a hostile one included,
 * with no Node and no tar binary. The output is deterministic: the same calls give the same
 * bytes. By default every entry has mode 0644, uid and gid 0 and mtime 0; withMetadata() sets
 * the bits a real `npm pack` carries.
 */
final class TarBuilder
{
    /** @var list<string> */
    private array $chunks = [];

    private int $mode = 0o644;

    private int $uid = 0;

    private int $gid = 0;

    private int $mtime = 0;

    public static function new(): self
    {
        return new self;
    }

    public function withMetadata(int $mode, int $uid, int $gid, int $mtime): self
    {
        [$this->mode, $this->uid, $this->gid, $this->mtime] = [$mode, $uid, $gid, $mtime];

        return $this;
    }

    public function file(string $name, string $content): self
    {
        return $this->entry($name, '0', $content);
    }

    public function dir(string $name): self
    {
        return $this->entry(rtrim($name, '/').'/', '5');
    }

    public function symlink(string $name, string $target): self
    {
        return $this->entry($name, '2', '', $target);
    }

    public function hardlink(string $name, string $target): self
    {
        return $this->entry($name, '1', '', $target);
    }

    /** A character device ('3'), block device ('4') or FIFO ('6'). */
    public function special(string $name, string $type): self
    {
        return $this->entry($name, $type);
    }

    /**
     * A PAX extended header ('x') that applies to the entry added next.
     *
     * @param  array<string, string>  $records
     */
    public function pax(array $records): self
    {
        $this->chunks[] = $this->block('PaxHeader/entry', 'x', self::paxData($records));

        return $this;
    }

    /** @param  array<string, string>  $records */
    public function paxGlobal(array $records): self
    {
        $this->chunks[] = $this->block('pax_global_header', 'g', self::paxData($records));

        return $this;
    }

    /** A GNU long-name header ('L') for the entry added next. */
    public function gnuLongName(string $name): self
    {
        $this->chunks[] = $this->block('././@LongLink', 'L', $name."\0");

        return $this;
    }

    /** A GNU long-link header ('K'). */
    public function gnuLongLink(string $target): self
    {
        $this->chunks[] = $this->block('././@LongLink', 'K', $target."\0");

        return $this;
    }

    /** Any entry, with any type flag. A name over 100 bytes is split into prefix and name. */
    public function entry(string $name, string $type, string $content = '', string $linkname = ''): self
    {
        $this->chunks[] = $this->block($name, $type, $content, $linkname);

        return $this;
    }

    /** An entry whose header checksum is wrong. */
    public function withBadChecksum(string $name, string $content = ''): self
    {
        $block = $this->block($name, '0', $content);
        $block[148] = $block[148] === '0' ? '1' : '0';
        $this->chunks[] = $block;

        return $this;
    }

    /** Raw bytes, as is. */
    public function raw(string $bytes): self
    {
        $this->chunks[] = $bytes;

        return $this;
    }

    public function tar(bool $terminate = true): string
    {
        return implode('', $this->chunks).($terminate ? str_repeat("\0", 1024) : '');
    }

    public function gz(bool $terminate = true): string
    {
        return gzencode($this->tar($terminate), 9);
    }

    /** @param array<string, string> $records */
    private static function paxData(array $records): string
    {
        $out = '';
        foreach ($records as $key => $value) {
            $body = " {$key}={$value}\n";
            $len = strlen($body) + 1;
            while (strlen((string) $len) + strlen($body) !== $len) {
                $len = strlen((string) $len) + strlen($body);
            }
            $out .= $len.$body;
        }

        return $out;
    }

    private function block(string $name, string $type, string $content = '', string $linkname = ''): string
    {
        $prefix = '';
        if (strlen($name) > 100) {
            $cut = strrpos(substr($name, 0, 156), '/');
            if ($cut === false || strlen($name) - $cut - 1 > 100) {
                throw new InvalidArgumentException('This name needs a PAX or GNU long-name header.');
            }
            [$prefix, $name] = [substr($name, 0, $cut), substr($name, $cut + 1)];
        }

        $header = str_pad($name, 100, "\0")
            .self::octal($this->mode, 8)
            .self::octal($this->uid, 8)
            .self::octal($this->gid, 8)
            .self::octal(strlen($content), 12)
            .self::octal($this->mtime, 12)
            .'        '
            .$type
            .str_pad($linkname, 100, "\0")
            ."ustar\0"
            .'00'
            .str_pad('', 32, "\0")
            .str_pad('', 32, "\0")
            .self::octal(0, 8)
            .self::octal(0, 8)
            .str_pad($prefix, 155, "\0");
        $header = str_pad($header, 512, "\0");

        $sum = array_sum(array_map('ord', str_split($header)));
        $header = substr_replace($header, sprintf('%06o', $sum)."\0 ", 148, 8);

        $padding = (512 - strlen($content) % 512) % 512;

        return $header.$content.str_repeat("\0", $padding);
    }

    private static function octal(int $value, int $width): string
    {
        return sprintf('%0'.($width - 1).'o', $value)."\0";
    }
}
