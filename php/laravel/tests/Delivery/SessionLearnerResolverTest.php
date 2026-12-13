<?php

namespace Tests\Delivery;

use Illuminate\Http\Request;
use Illuminate\Session\ArraySessionHandler;
use Illuminate\Session\Store;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Learner\SessionLearnerResolver;

class SessionLearnerResolverTest extends TestCase
{
    private function request(): Request
    {
        $request = Request::create('/');
        $request->setLaravelSession(new Store('test', new ArraySessionHandler(120)));

        return $request;
    }

    #[Test]
    public function it_is_a_learner_resolver(): void
    {
        $this->assertInstanceOf(LearnerResolver::class, new SessionLearnerResolver);
    }

    #[Test]
    public function current_mints_a_key_once_and_keeps_it_in_the_session(): void
    {
        $request = $this->request();
        $resolver = new SessionLearnerResolver;

        $key = $resolver->current($request);

        $this->assertMatchesRegularExpression('/\A[0-9a-f]{32}\z/', $key);
        $this->assertSame($key, $resolver->current($request));
        $this->assertSame($key, $request->session()->get(SessionLearnerResolver::SESSION_KEY));
        $this->assertNotSame($key, $request->session()->getId());
    }

    #[Test]
    public function a_malformed_key_is_replaced(): void
    {
        $request = $this->request();
        $request->session()->put(SessionLearnerResolver::SESSION_KEY, 'not-a-key');

        $this->assertMatchesRegularExpression('/\A[0-9a-f]{32}\z/', (new SessionLearnerResolver)->current($request));
    }

    #[Test]
    public function known_never_mints(): void
    {
        $request = $this->request();
        $resolver = new SessionLearnerResolver;

        $this->assertNull($resolver->known($request));
        $this->assertNull($request->session()->get(SessionLearnerResolver::SESSION_KEY));

        $key = $resolver->current($request);
        $this->assertSame($key, $resolver->known($request));
    }

    #[Test]
    public function known_rejects_a_malformed_key(): void
    {
        $request = $this->request();
        $request->session()->put(SessionLearnerResolver::SESSION_KEY, 'nope');

        $this->assertNull((new SessionLearnerResolver)->known($request));
    }
}
