<?php

namespace Tests\Feature\Grout;

use App\Http\Middleware\GroutBearer;
use App\Models\ContentInstance;
use App\Models\LearnerState;
use App\Models\LearningEvent;
use App\Models\StateIncident;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\SendsGroutBearer;
use Tests\TestCase;

/**
 * The credential on the state, events and incidents endpoints (the frame-isolation spec): a bearer
 * token scoped to one learner and one content instance, and nothing else. No session, no CSRF.
 */
class BearerApiTest extends TestCase
{
    use RefreshDatabase;
    use SendsGroutBearer;

    private const NUB = 'estimation-earth-circumference';

    private const MCQ = 'photosynthesis-inputs';

    private const URL = '/grout/state/estimation-demo/'.self::NUB;

    private const EVENT = '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","event":{"verb":"x"}}';

    private const DISCARD = '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"corrupt"}';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
    }

    #[Test]
    public function no_token_is_401_and_writes_nothing(): void
    {
        $unauthenticated = ['ok' => false, 'code' => 'unauthenticated'];

        $this->raw('GET', self::URL, '')->assertUnauthorized()->assertExactJson($unauthenticated);
        $this->raw('PUT', self::URL, '{"value":1}')->assertUnauthorized()->assertExactJson($unauthenticated);
        $this->raw('POST', '/grout/events', self::EVENT)->assertUnauthorized()->assertExactJson($unauthenticated);
        $this->raw('POST', '/grout/incidents', self::DISCARD)->assertUnauthorized()->assertExactJson($unauthenticated);

        $this->assertSame(0, LearnerState::count());
        $this->assertSame(0, LearningEvent::count());
        $this->assertSame(0, StateIncident::count());
    }

    #[Test]
    public function a_session_alone_is_401(): void
    {
        $this->withSession(['grout.learner_key' => str_repeat('a', 32)]);

        $this->raw('GET', self::URL, '')->assertUnauthorized();
        $this->raw('PUT', self::URL, '{"value":1}')->assertUnauthorized();
        $this->assertSame(0, LearnerState::count());
    }

    #[Test]
    public function an_unknown_or_expired_token_is_401(): void
    {
        $this->raw('GET', self::URL, '', ['HTTP_AUTHORIZATION' => 'Bearer grt_'.str_repeat('A', 43)])->assertUnauthorized();
        $this->raw('GET', self::URL, '', ['HTTP_AUTHORIZATION' => 'Bearer not-a-token'])->assertUnauthorized();

        $header = $this->groutBearerHeader('estimation-demo', str_repeat('a', 32));
        $this->raw('GET', self::URL, '', $header)->assertOk();

        $this->travel(config('grout.token_ttl') + 1)->seconds();
        $this->raw('GET', self::URL, '', $header)->assertUnauthorized();
    }

    #[Test]
    public function a_token_for_other_content_is_403(): void
    {
        $this->useGroutBearer('estimation-demo');
        $forbidden = ['ok' => false, 'code' => 'forbidden'];

        $this->raw('GET', '/grout/state/photosynthesis-demo/'.self::MCQ, '')->assertForbidden()->assertExactJson($forbidden);
        $this->raw('PUT', '/grout/state/photosynthesis-demo/'.self::MCQ, '{"value":1}')->assertForbidden();
        $this->raw('POST', '/grout/events', str_replace('estimation-demo', 'photosynthesis-demo', self::EVENT))->assertForbidden();
        $this->raw('POST', '/grout/incidents', str_replace('estimation-demo', 'photosynthesis-demo', self::DISCARD))->assertForbidden();

        $this->assertSame(0, LearnerState::count());
        $this->assertSame(0, LearningEvent::count());
        $this->assertSame(0, StateIncident::count());
    }

    #[Test]
    public function the_tokens_learner_owns_the_row(): void
    {
        $this->useGroutBearer('estimation-demo', str_repeat('d', 32));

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
        $this->useGroutBearer('estimation-demo');

        $this->raw('PUT', self::URL, '{"value":1}', ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertExactJson(['ok' => true]);
        $this->raw('POST', '/grout/events', self::EVENT, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertNoContent();
    }

    #[Test]
    public function a_bound_content_parameter_is_still_scoped(): void
    {
        // The order regression the middleware priority exists to prevent, built by hand: the
        // route's {content} is already a model when GroutBearer reads it.
        $plain = $this->mintGroutToken('estimation-demo', str_repeat('a', 32));
        $through = fn (string $publicId) => (function () use ($plain, $publicId) {
            $request = Request::create('/x/'.$publicId, 'GET', server: ['HTTP_AUTHORIZATION' => "Bearer {$plain}"]);
            $route = (new RoutingRoute('GET', '/x/{content}', []))->bind($request);
            $route->setParameter('content', ContentInstance::where('public_id', $publicId)->sole());
            $request->setRouteResolver(fn () => $route);

            return app(GroutBearer::class)->handle($request, fn () => response('ok'))->getStatusCode();
        })();

        $this->assertSame(403, $through('photosynthesis-demo'));
        $this->assertSame(200, $through('estimation-demo'));
    }

    private function raw(string $method, string $uri, string $body, array $server = []): TestResponse
    {
        return $this->call($method, $uri, [], [], [], array_merge([
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $server), $body);
    }
}
