<?php

namespace WebNubs\Laravel\Delivery\Prebuilt;

use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;

/**
 * The active runtime and player. Each is read from the database once per instance; the container
 * holds one per request (a scoped binding), and PrebuiltSet calls forget() after it activates a set.
 */
final class ActiveSets
{
    /** @var array<string, array{0: ?PrebuiltSetRecord, 1: ?SetManifest}> */
    private array $read = [];

    public function runtime(): ?PrebuiltSetRecord
    {
        return $this->read(SetKind::Runtime)[0];
    }

    public function player(): ?PrebuiltSetRecord
    {
        return $this->read(SetKind::Player)[0];
    }

    public function manifest(SetKind $kind): ?SetManifest
    {
        return $this->read($kind)[1];
    }

    public function forget(): void
    {
        $this->read = [];
    }

    /** @return array{0: ?PrebuiltSetRecord, 1: ?SetManifest} */
    private function read(SetKind $kind): array
    {
        return $this->read[$kind->value] ??= (function () use ($kind) {
            $record = PrebuiltSetRecord::where('kind', $kind->value)->where('active', true)->first();

            return [$record, $record === null ? null : SetManifest::fromArray($kind, $record->manifest)];
        })();
    }
}
