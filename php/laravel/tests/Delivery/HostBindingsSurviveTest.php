<?php

namespace Tests\Delivery;

use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Page\PlayerEndpoints;
use WebNubs\Laravel\Delivery\State\StateStore;

/** A binding a host makes before the package's provider registers is the one that stays. */
final class HostBindingsSurviveTest extends PackageTestCase
{
    public static ContentResolver $content;

    public static LearnerResolver $learner;

    protected function defineEnvironment($app): void
    {
        parent::defineEnvironment($app);

        self::$content = new class implements ContentResolver
        {
            public function find(string $contentId): ?PublishedContent { return null; }
        };
        self::$learner = new class implements LearnerResolver
        {
            public function current(Request $request): string { return 'k'; }

            public function known(Request $request): ?string { return 'k'; }
        };
        $app->bind(ContentResolver::class, fn () => self::$content);
        $app->bind(LearnerResolver::class, fn () => self::$learner);
        $app->bind(StateStore::class, fn () => throw new \LogicException('the host\'s own store'));
        $app->bind(PlayerEndpoints::class, fn () => throw new \LogicException('the host\'s own endpoints'));
    }

    #[Test]
    public function a_binding_made_before_the_provider_registers_survives(): void
    {
        $this->assertSame(self::$content, app(ContentResolver::class));
        $this->assertSame(self::$learner, app(LearnerResolver::class));

        foreach ([StateStore::class => 'store', PlayerEndpoints::class => 'endpoints'] as $abstract => $what) {
            try {
                app($abstract);
                $this->fail("the host's {$what} binding was overwritten");
            } catch (\LogicException $e) {
                $this->assertStringContainsString("the host's own {$what}", $e->getMessage());
            }
        }
    }
}
