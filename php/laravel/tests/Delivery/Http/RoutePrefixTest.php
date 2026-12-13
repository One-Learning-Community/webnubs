<?php

namespace Tests\Delivery\Http;

use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\Test;

class RoutePrefixTest extends DeliveryTestCase
{
    protected function defineEnvironment($app): void
    {
        parent::defineEnvironment($app);

        $app['config']->set('webnubs.delivery.prefix', 'learn');
    }

    #[Test]
    public function the_prefix_names_both_the_paths_and_the_routes(): void
    {
        $this->assertSame(url('/learn/state/c/w'), route('learn.state.show', ['content' => 'c', 'widget' => 'w']));
        $this->assertSame(url('/learn/state/c/w'), route('learn.state.update', ['content' => 'c', 'widget' => 'w']));
        $this->assertSame(url('/learn/events'), route('learn.events.store'));
        $this->assertSame(url('/learn/incidents'), route('learn.incidents.store'));
        $this->assertSame(url('/learn/tokens'), route('learn.tokens.store'));
        $this->assertFalse(Route::has('webnubs.state.show'));

        $this->useBearer('estimation-demo');
        $this->raw('GET', '/learn/state/estimation-demo/'.self::NUB)->assertOk();
        $this->raw('GET', self::URL)->assertNotFound();
    }
}
