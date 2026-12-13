<?php

namespace WebNubs\Laravel\Delivery\Page;

use Illuminate\Http\Request;
use InvalidArgumentException;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Prebuilt\ActiveSets;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Delivery\State\StateStore;

/**
 * What a page needs to show published content with the player: one import map, one boot script,
 * and a data block per placement. Writing the markup is the caller's.
 *
 * A placement is either a block (the player's data contract, dataFormat 1) or a refusal: content
 * that names a module that is not installed, or at a configVersion the module's form schema is
 * not at, is refused in its own placement and the rest of the page is shown.
 *
 * Each block's bearer token is minted for the page learner and that placement's content id, and
 * is the only credential its endpoints accept. The learner key itself is in no block.
 */
final class PlayerPage
{
    private const DATA_FORMAT = 1;

    public function __construct(
        private readonly ContentResolver $content,
        private readonly LearnerResolver $learners,
        private readonly AccessTokens $tokens,
        private readonly StateStore $store,
        private readonly ViewerInputs $inputs,
        private readonly RuntimeImportMap $importMap,
        private readonly ActiveSets $active,
        private readonly AssetsUrl $assets,
        private readonly PlayerPolicy $policy,
        private readonly CspNonce $nonce,
        private readonly PlayerEndpoints $endpoints,
    ) {}

    /**
     * @param  list<string>  $contentIds  in page order
     *
     * @throws InvalidArgumentException a content id twice, or one the resolver does not know
     * @throws RuntimeNotInstalled
     * @throws PlayerNotInstalled
     */
    public function render(array $contentIds, Request $request): PlayerPageData
    {
        $found = [];
        foreach ($contentIds as $id) {
            if (isset($found[$id])) {
                throw new InvalidArgumentException("Content \"{$id}\" is placed twice on one page; a placement's id is its state scope, so each id may appear once.");
            }
            $found[$id] = $this->find($id);
        }

        $framed = Isolation::current() === Isolation::Frame;
        $importMap = $framed ? $this->importMap->forFramedOuterPage() : $this->importMap->forPage();

        $placements = [];
        foreach ($found as $id => $content) {
            try {
                $placements[] = Placement::block((string) $id, $framed ? $this->framedBlock($content, $request) : $this->inlineBlock($content, $request));
            } catch (ModuleNotInstalled|ConfigVersionMismatch $refusal) {
                $placements[] = Placement::refused((string) $id, $refusal->getMessage());
            }
        }

        [$bootUrl, $bootIntegrity] = $this->script(fn ($player) => $player->boot);

        return new PlayerPageData($importMap, $placements, $bootUrl, $bootIntegrity, $this->nonce->value(), $this->policy->directives());
    }

    /**
     * The frame document of one content id: its block, the map it needs (the runtime, the viewer and
     * the player's entries, the port adapter included), and its boot script.
     *
     * @return array{title: string, block: array<string, mixed>, importMap: array{imports: array<string, string>, integrity: array<string, string>}, bootUrl: string, bootIntegrity: string, nonce: string}
     *
     * @throws InvalidArgumentException content the resolver does not know
     * @throws ModuleNotInstalled
     * @throws ConfigVersionMismatch
     */
    public function frame(string $contentId): array
    {
        $content = $this->find($contentId);
        $importMap = $this->importMap->forFrame();
        [$bootUrl, $bootIntegrity] = $this->script(fn ($player) => $player->frameBoot);

        return [
            'title' => $content->displayTitle(),
            'block' => [
                'dataFormat' => self::DATA_FORMAT,
                ...$this->inputs->forContent($content),
                'frame' => [
                    'hostOrigin' => PlayerPolicy::hostOrigin(),
                    'capacityBytes' => $this->store->capacityBytes(),
                    'capacityProvenance' => $this->store->capacityProvenance(),
                ],
            ],
            'importMap' => $importMap,
            'bootUrl' => $bootUrl,
            'bootIntegrity' => $bootIntegrity,
            'nonce' => $this->nonce->value(),
        ];
    }

    private function find(string $contentId): PublishedContent
    {
        return $this->content->find($contentId)
            ?? throw new InvalidArgumentException("Content \"{$contentId}\" is not known to the ContentResolver.");
    }

    /** @return array<string, mixed> */
    private function inlineBlock(PublishedContent $content, Request $request): array
    {
        return [
            'dataFormat' => self::DATA_FORMAT,
            'mode' => 'inline',
            ...$this->inputs->forContent($content),
            'persistence' => $this->persistence($content, $request),
        ];
    }

    /**
     * Frame mode: the outer page holds the bearer token and the endpoints and nothing else of the
     * content. The inputs are still built, and thrown away, so a placement the frame would refuse is
     * refused here, in its own status line, instead of as a blank frame.
     *
     * @return array<string, mixed>
     */
    private function framedBlock(PublishedContent $content, Request $request): array
    {
        $this->inputs->forContent($content);

        return [
            'dataFormat' => self::DATA_FORMAT,
            'mode' => 'frame',
            'frameUrl' => $this->endpoints->frame($content->id),
            'title' => $content->displayTitle(),
            'hostOrigin' => PlayerPolicy::hostOrigin(),
            'contentInstanceId' => $content->id,
            'persistence' => $this->persistence($content, $request),
        ];
    }

    /**
     * The bearer token travels here and nowhere else, never in an inline script. The CSRF token is
     * spent only on refreshing it; with no session there is none, and the refresh then fails closed.
     *
     * @return array<string, mixed>
     */
    private function persistence(PublishedContent $content, Request $request): array
    {
        // The page learner is minted here if the host's scheme mints, and the token is bound to
        // it: every request the page's adapter makes then names this learner without a session.
        $learner = $this->learners->current($request);

        return [
            'stateUrl' => $this->endpoints->state(),
            'eventsUrl' => $this->endpoints->events(),
            'incidentsUrl' => $this->endpoints->incidents(),
            'token' => $this->tokens->mint($learner, $content->id),
            'tokenRefreshUrl' => $this->endpoints->tokenRefresh(),
            ...($request->hasSession() ? ['csrfToken' => $request->session()->token()] : []),
            'capacityBytes' => $this->store->capacityBytes(),
            'capacityProvenance' => $this->store->capacityProvenance(),
        ];
    }

    /**
     * @param  callable(\WebNubs\Laravel\Delivery\Prebuilt\SetManifest): ?string  $pick
     * @return array{0: string, 1: string} URL and integrity of one of the active player's scripts
     */
    private function script(callable $pick): array
    {
        $player = $this->active->manifest(SetKind::Player) ?? throw new PlayerNotInstalled;
        $file = $pick($player);
        $integrity = $file === null ? null : ($player->files[$file] ?? null);
        if ($file === null || $integrity === null) {
            throw new PlayerNotInstalled;
        }

        return [$this->assets->to("{$player->kind->dir()}/{$player->build}/{$file}"), $integrity];
    }
}
