<?php

namespace WebNubs\Laravel\Delivery\Page;

/** The endpoints of the package's own routes, found by route name under `webnubs.delivery.prefix`. */
final class RouteEndpoints implements PlayerEndpoints
{
    public function state(): string
    {
        $url = route($this->name('state.show'), ['content' => '__content__', 'widget' => '__widget__']);

        return str_replace('/__content__/__widget__', '', $url);
    }

    public function events(): string
    {
        return route($this->name('events.store'));
    }

    public function incidents(): string
    {
        return route($this->name('incidents.store'));
    }

    public function tokenRefresh(): string
    {
        return route($this->name('tokens.store'));
    }

    public function frame(string $contentId): string
    {
        return route($this->name('frame'), ['content' => $contentId]);
    }

    public function hostRecord(): string
    {
        return str_replace('/__content__', '', route($this->name('host-record.show'), ['content' => '__content__']));
    }

    public function result(): string
    {
        return str_replace('/__content__', '', route($this->name('result.update'), ['content' => '__content__']));
    }

        private function name(string $route): string
    {
        return trim((string) config('webnubs.delivery.prefix'), '/').'.'.$route;
    }
}
