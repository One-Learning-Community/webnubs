<?php

namespace Tests\Delivery;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Support\MissingBinding;

class MissingBindingTest extends PackageTestCase
{
    #[Test]
    public function content_resolver_unbound_names_the_interface(): void
    {
        try {
            app(ContentResolver::class);
            $this->fail('An unbound ContentResolver must throw.');
        } catch (MissingBinding $e) {
            $this->assertStringContainsString('ContentResolver', $e->getMessage());
            $this->assertStringContainsString('bind', $e->getMessage());
        }
    }

    #[Test]
    public function learner_resolver_unbound_names_the_interface(): void
    {
        try {
            app(LearnerResolver::class);
            $this->fail('An unbound LearnerResolver must throw.');
        } catch (MissingBinding $e) {
            $this->assertStringContainsString('LearnerResolver', $e->getMessage());
            $this->assertStringContainsString('bind', $e->getMessage());
        }
    }

    #[Test]
    public function a_host_binding_replaces_the_error(): void
    {
        $resolver = new class implements ContentResolver
        {
            public function find(string $contentId): ?\WebNubs\Laravel\Delivery\Content\PublishedContent
            {
                return null;
            }
        };
        $this->app->instance(ContentResolver::class, $resolver);

        $this->assertSame($resolver, app(ContentResolver::class));
    }
}
