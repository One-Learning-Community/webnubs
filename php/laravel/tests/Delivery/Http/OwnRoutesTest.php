<?php

namespace Tests\Delivery\Http;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\Test;
use WebNubs\Laravel\Delivery\Http\LearnerScope;
use WebNubs\Laravel\Delivery\Http\Middleware\Bearer;
use WebNubs\Laravel\Delivery\Http\StateEndpoint;
use WebNubs\Laravel\Delivery\Models\StateIncident;

/** A host that does not want the package's routes calls the same services from its own. */
class OwnRoutesTest extends DeliveryTestCase
{
    protected function routesOn(): bool
    {
        return false;
    }

    #[Test]
    public function with_routes_off_the_package_registers_none(): void
    {
        foreach (['state.show', 'state.update', 'events.store', 'incidents.store', 'tokens.store'] as $name) {
            $this->assertFalse(Route::has("webnubs.{$name}"), $name);
        }

        $this->useBearer('estimation-demo');
        $this->raw('GET', self::URL)->assertNotFound();
        $this->raw('POST', '/webnubs/events', '{}')->assertNotFound();
        $this->raw('POST', '/webnubs/tokens', '{}')->assertNotFound();
    }

    #[Test]
    public function a_host_route_calls_the_same_services(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        Route::middleware(Bearer::class)->put('/my/state/{content}/{widget}', fn (Request $request, string $content, string $widget) => response()->json(
            app(StateEndpoint::class)->write(app(LearnerScope::class)->forState($request, $content, $widget), $request->getContent()),
        ))->where('widget', '.+');

        $this->useBearer('estimation-demo');

        $this->raw('PUT', '/my/state/estimation-demo/'.self::NUB, '{"value":"small"}')->assertExactJson(['ok' => true]);
        $this->raw('PUT', '/my/state/estimation-demo/'.self::NUB, '{"value":'.json_encode(str_repeat('x', 4096)).'}')
            ->assertOk()
            ->assertExactJson(['ok' => false, 'code' => 'budget']);
        $this->assertSame(1, StateIncident::where('code', 'budget')->count());

        // A refusal thrown by a service renders itself on the host's route, too.
        $this->raw('PUT', '/my/state/estimation-demo/no-such-widget', '{"value":1}')->assertNotFound();
        $this->raw('PUT', '/my/state/photosynthesis-demo/'.self::OTHER, '{"value":1}')->assertForbidden();
    }
}
