<?php

namespace Tests\Delivery\Http;

use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\Test;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Http\Middleware\Bearer;
use WebNubs\Laravel\Delivery\Models\LearnerState;
use WebNubs\Laravel\Delivery\Models\LearningEvent;
use WebNubs\Laravel\Delivery\Models\StateIncident;

/**
 * The credential on the state, events and incidents endpoints: a bearer token scoped to one
 * learner and one content id, and nothing else. No session, no CSRF.
 */
class BearerTest extends DeliveryTestCase
{
    private const EVENT = '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","event":{"verb":"x"}}';

    private const DISCARD = '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"corrupt"}';

    #[Test]
    public function no_token_is_401_and_writes_nothing(): void
    {
        $unauthenticated = ['ok' => false, 'code' => 'unauthenticated'];

        $this->raw('GET', self::URL)->assertUnauthorized()->assertExactJson($unauthenticated);
        $this->raw('PUT', self::URL, '{"value":1}')->assertUnauthorized()->assertExactJson($unauthenticated);
        $this->raw('POST', '/webnubs/events', self::EVENT)->assertUnauthorized()->assertExactJson($unauthenticated);
        $this->raw('POST', '/webnubs/incidents', self::DISCARD)->assertUnauthorized()->assertExactJson($unauthenticated);

        $this->assertSame(0, LearnerState::count());
        $this->assertSame(0, LearningEvent::count());
        $this->assertSame(0, StateIncident::count());
    }

    #[Test]
    public function a_session_alone_is_401(): void
    {
        $this->withSession(['grout.learner_key' => str_repeat('a', 32)]);

        $this->raw('GET', self::URL)->assertUnauthorized();
        $this->raw('PUT', self::URL, '{"value":1}')->assertUnauthorized();
        $this->assertSame(0, LearnerState::count());
    }

    #[Test]
    public function an_unknown_or_expired_token_is_401(): void
    {
        $this->raw('GET', self::URL, '', ['HTTP_AUTHORIZATION' => 'Bearer grt_'.str_repeat('A', 43)])->assertUnauthorized();
        $this->raw('GET', self::URL, '', ['HTTP_AUTHORIZATION' => 'Bearer not-a-token'])->assertUnauthorized();

        $header = $this->bearerHeader('estimation-demo', str_repeat('a', 32));
        $this->raw('GET', self::URL, '', $header)->assertOk();

        $this->travel(config('webnubs.delivery.token_ttl') + 1)->seconds();
        $this->raw('GET', self::URL, '', $header)->assertUnauthorized();
    }

    #[Test]
    public function a_token_for_other_content_is_403(): void
    {
        $this->useBearer('estimation-demo');
        $forbidden = ['ok' => false, 'code' => 'forbidden'];

        $this->raw('GET', '/webnubs/state/photosynthesis-demo/'.self::OTHER)->assertForbidden()->assertExactJson($forbidden);
        $this->raw('PUT', '/webnubs/state/photosynthesis-demo/'.self::OTHER, '{"value":1}')->assertForbidden();
        $this->raw('POST', '/webnubs/events', str_replace('estimation-demo', 'photosynthesis-demo', self::EVENT))->assertForbidden();
        $this->raw('POST', '/webnubs/incidents', str_replace('estimation-demo', 'photosynthesis-demo', self::DISCARD))->assertForbidden();

        $this->assertSame(0, LearnerState::count());
        $this->assertSame(0, LearningEvent::count());
        $this->assertSame(0, StateIncident::count());
    }

    #[Test]
    public function the_tokens_learner_owns_the_row(): void
    {
        $this->useBearer('estimation-demo', str_repeat('d', 32));

        $this->raw('PUT', self::URL, '{"value":"mine"}')->assertExactJson(['ok' => true]);

        $this->assertSame(str_repeat('d', 32), LearnerState::sole()->learner_key);
    }

    #[Test]
    public function bearer_needs_no_csrf_and_is_not_refused_cross_site(): void
    {
        $this->app->bind(PreventRequestForgery::class, fn ($app) => new class($app, $app['encrypter']) extends PreventRequestForgery
        {
            protected function runningUnitTests()
            {
                return false;
            }
        });
        $this->useBearer('estimation-demo');

        $this->raw('PUT', self::URL, '{"value":1}', ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertExactJson(['ok' => true]);
        $this->raw('POST', '/webnubs/events', self::EVENT, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertNoContent();
    }

    #[Test]
    public function a_content_parameter_that_is_not_a_string_fails_closed(): void
    {
        $plain = app(AccessTokens::class)->mint(str_repeat('a', 32), 'estimation-demo');
        $request = Request::create('/x', 'GET', server: ['HTTP_AUTHORIZATION' => "Bearer {$plain}"]);
        $request->setRouteResolver(fn () => new class
        {
            public function parameter(string $name): object
            {
                return new \stdClass;
            }
        });

        $response = app(Bearer::class)->handle($request, fn () => response('ok'));

        $this->assertSame(403, $response->getStatusCode());
    }

    #[Test]
    public function a_request_that_skipped_the_middleware_has_no_learner_and_is_refused(): void
    {
        $this->app['router']->get('/unguarded/{content}/{widget}', fn (Request $r, string $content, string $widget) => response()->json(
            app(\WebNubs\Laravel\Delivery\Http\StateEndpoint::class)->read(
                app(\WebNubs\Laravel\Delivery\Http\LearnerScope::class)->forState($r, $content, $widget),
            ),
        ));

        $this->raw('GET', '/unguarded/estimation-demo/'.self::NUB)->assertUnauthorized();
    }

    #[Test]
    public function an_oversized_events_body_is_refused_without_being_decoded(): void
    {
        $this->useBearer('estimation-demo');
        $big = '{"contentInstanceId":"estimation-demo","pad":"'.str_repeat('x', 70000);   // not even valid JSON

        $this->raw('POST', '/webnubs/events', $big)->assertStatus(413);
    }
}
