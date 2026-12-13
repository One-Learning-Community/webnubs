<?php

namespace Tests\Delivery\Http;

use Illuminate\Testing\TestResponse;
use Tests\Delivery\Fixtures\ArrayContentResolver;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Learner\SessionLearnerResolver;

/**
 * The package's default routes, over a host that binds a ContentResolver (two contents) and the
 * session learner. Bodies are sent raw: putJson re-encodes PHP arrays and cannot express `{}`.
 */
abstract class DeliveryTestCase extends PackageTestCase
{
    protected const NUB = 'estimation-earth-circumference';

    protected const MCQ = 'estimation-seconds-per-day';

    protected const OTHER = 'photosynthesis-inputs';

    protected const URL = '/webnubs/state/estimation-demo/'.self::NUB;

    protected function defineEnvironment($app): void
    {
        parent::defineEnvironment($app);

        $app['config']->set('app.key', 'base64:'.base64_encode(str_repeat('k', 32)));
        $app['config']->set('webnubs.delivery.routes', $this->routesOn());
    }

    protected function routesOn(): bool
    {
        return true;
    }

    protected function setUp(): void
    {
        parent::setUp();

        $this->app->instance(ContentResolver::class, new ArrayContentResolver([
            'estimation-demo' => [self::NUB, self::MCQ, 'unit/é'],
            'photosynthesis-demo' => [self::OTHER],
        ]));
        $this->app->bind(LearnerResolver::class, SessionLearnerResolver::class);
    }

    /** Mint a token for this content and learner and send it on every later request. */
    protected function useBearer(string $contentId, ?string $learnerKey = null): string
    {
        $learnerKey ??= bin2hex(random_bytes(16));
        $plain = app(AccessTokens::class)->mint($learnerKey, $contentId);
        $this->withServerVariables(['HTTP_AUTHORIZATION' => "Bearer {$plain}"]);

        return $learnerKey;
    }

    /** @return array<string, string> a one-request Authorization header for a learner */
    protected function bearerHeader(string $contentId, string $learnerKey): array
    {
        return ['HTTP_AUTHORIZATION' => 'Bearer '.app(AccessTokens::class)->mint($learnerKey, $contentId)];
    }

    protected function raw(string $method, string $uri, string $body = '', array $server = []): TestResponse
    {
        return $this->call($method, $uri, [], [], [], array_merge([
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $server), $body);
    }

    protected function decoded(TestResponse $response): object
    {
        return json_decode($response->getContent(), false, flags: JSON_THROW_ON_ERROR);
    }
}
