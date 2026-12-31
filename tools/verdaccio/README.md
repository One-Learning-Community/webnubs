# Local registry

A Verdaccio instance for installing `@webnubs/*` the way a consumer would, without this
repository being on the consumer's disk and without the public `@webnubs` scope existing.

## Start it

```sh
docker compose -f tools/verdaccio/docker-compose.yml up -d
pnpm publish:local
```

`publish:local` builds the workspace, then publishes every non-private package under
`packages/` and `widgets/`, and the specification. `--dry-run` lists them. `--only <name>`,
repeated as needed, publishes just those. Run it again after any change; it replaces the version
in place rather than failing, and says which packages it replaced.

The docs' walkthrough test (`pnpm --filter @webnubs/docs walkthrough --from local`) starts a
Verdaccio of its own from this folder's `config.yaml`, on a free port and with temporary storage,
so it needs neither Docker nor this container.

## Consume it

Two lines in the consuming project's `.npmrc`:

```
@webnubs:registry=http://localhost:4873
//localhost:4873/:_authToken=local-dev-token
```

The token is a placeholder. The registry allows anonymous writes to the `@webnubs` scope;
npm merely refuses to attempt a publish without _some_ token, so one has to exist.

Only the `@webnubs` scope is redirected. Everything else keeps resolving through the
consumer's normal registry, and Verdaccio proxies and caches npmjs for anything it is
asked for directly.

## Stop, and reset

```sh
docker compose -f tools/verdaccio/docker-compose.yml down            # stop, keep packages
docker compose -f tools/verdaccio/docker-compose.yml down -v         # stop, discard them
```

## Two things worth knowing

**It must be `pnpm publish`.** The workspace uses `workspace:*` and `catalog:` specifiers throughout. Only pnpm rewrites those to real versions while packing; `npm publish` uploads
the literal strings, producing manifests that install nowhere without erroring at publish
time. `scripts/publish-local.mjs` exists largely to make that unforgettable.

**The `@webnubs` scope does not proxy upstream.** A missing package returns 404 rather
than falling through to npmjs. If it fell through, a package published under an unclaimed
scope by anybody else could silently stand in for the workspace build under test.

## Scope

This is a development tool. It is deliberately outside `scripts/check-toolchain.mjs` —
nothing it does reaches a build artifact, so its image is pinned by major rather than
exactly. Do not expose it beyond loopback: anonymous publish is on.
