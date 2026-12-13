<?php

namespace Tests\Delivery\Http;

use Closure;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\HttpFoundation\Response;

/** `delivery.frame_middleware`: a host puts its own gate in front of the frame document. */
final class FrameMiddlewareTest extends DeliveryTestCase
{
    protected function defineEnvironment($app): void
    {
        parent::defineEnvironment($app);

        $app['config']->set('webnubs.delivery.frame_middleware', ['web', FrameGate::class]);
    }

    #[Test]
    public function a_host_middleware_runs_before_the_frame_is_answered(): void
    {
        // Inline isolation would answer 404; the host's gate answers first.
        $this->get('/webnubs/frame/estimation-demo')->assertForbidden();
    }
}

final class FrameGate
{
    public function handle(Request $request, Closure $next): Response
    {
        return response('no', 403);
    }
}
