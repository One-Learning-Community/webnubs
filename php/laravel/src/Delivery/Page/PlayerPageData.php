<?php

namespace WebNubs\Laravel\Delivery\Page;

/** Everything a page needs to write: the one import map, the placements, the boot script, the nonce and the policy. */
final readonly class PlayerPageData
{
    /**
     * @param  array{imports: array<string, string>, integrity: array<string, string>}  $importMap
     * @param  list<Placement>  $placements
     * @param  array<string, list<string>>  $policy
     */
    public function __construct(
        private array $importMap,
        private array $placements,
        private string $bootUrl,
        private string $bootIntegrity,
        private string $nonce,
        private array $policy,
    ) {}

    /** @return array{imports: array<string, string>, integrity: array<string, string>} */
    public function importMap(): array
    {
        return $this->importMap;
    }

    /** @return list<Placement> */
    public function placements(): array
    {
        return $this->placements;
    }

    public function bootUrl(): string
    {
        return $this->bootUrl;
    }

    public function bootIntegrity(): string
    {
        return $this->bootIntegrity;
    }

    public function nonce(): string
    {
        return $this->nonce;
    }

    /** @return array<string, list<string>> */
    public function policy(): array
    {
        return $this->policy;
    }
}
