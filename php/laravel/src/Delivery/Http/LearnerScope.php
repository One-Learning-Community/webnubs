<?php

namespace WebNubs\Laravel\Delivery\Http;

use Illuminate\Http\Request;
use JsonException;
use stdClass;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Delivery\Http\Middleware\Bearer;
use WebNubs\Laravel\Delivery\State\AttemptRecord;
use WebNubs\Laravel\Delivery\State\StateScope;

/**
 * Who a bearer request is and what it addresses.
 *
 * SCOPE IS NEVER TAKEN FROM A BODY OR QUERY except the content id an events or incidents body
 * names, and that is checked against the token's. The learner comes from the verified token alone
 * (the `Bearer` middleware's request attribute); a request that did not pass `Bearer` has none and
 * is refused 401, so a host route that forgets the middleware fails closed.
 */
final class LearnerScope
{
    private const BODY = 'webnubs.body';

    public function __construct(private readonly ContentResolver $content) {}

    public function forState(Request $request, string $contentId, string $widgetId): StateScope
    {
        $learner = $this->learner($request, $contentId);
        $content = $this->content->find($contentId) ?? throw Refusal::notFound();

        if (! $content->hasWidget($widgetId)) {
            throw Refusal::notFound();
        }

        return new StateScope($learner, $content->id, $widgetId);
    }

    /** @return array{learnerKey: string, content: PublishedContent} */
    /**
     * The scope of the viewer's own record: this learner and this content, with an empty widget
     * id. ENVELOPE-007 makes every widget id non-empty, so the empty one names no widget, and an
     * incident recorded against it is the host's own.
     */
    public function forHostRecord(Request $request, string $contentId): StateScope
    {
        $learner = $this->learner($request, $contentId);
        $content = $this->content->find($contentId) ?? throw Refusal::notFound();

        return new StateScope($learner, $content->id, '');
    }

        public function forBody(Request $request): array
    {
        $named = $this->body($request)->contentInstanceId ?? null;
        if (! is_string($named)) {
            throw Refusal::unprocessable('contentInstanceId', 'contentInstanceId must be a string.');
        }

        $learner = $this->learner($request, $named);
        $content = $this->content->find($named) ?? throw Refusal::notFound();

        return ['learnerKey' => $learner, 'content' => $content];
    }

    /** The request body as a JSON object, decoded once in object mode. */
    public function body(Request $request): stdClass
    {
        $cached = $request->attributes->get(self::BODY);
        if ($cached instanceof stdClass) {
            return $cached;
        }

        try {
            $body = AttemptRecord::decodeValue($request->getContent(), 1);
        } catch (JsonException $e) {
            throw Refusal::unprocessable('body', 'The body must be JSON: '.$e->getMessage());
        }

        if (! $body instanceof stdClass) {
            throw Refusal::unprocessable('body', 'The body must be a JSON object.');
        }

        $request->attributes->set(self::BODY, $body);

        return $body;
    }

    private function learner(Request $request, string $contentId): string
    {
        $learner = $request->attributes->get(Bearer::LEARNER);
        $scoped = $request->attributes->get(Bearer::CONTENT);

        if (! is_string($learner) || ! is_string($scoped)) {
            throw Refusal::unauthenticated();
        }
        if (! hash_equals($scoped, $contentId)) {
            throw Refusal::forbidden();
        }

        return $learner;
    }
}
