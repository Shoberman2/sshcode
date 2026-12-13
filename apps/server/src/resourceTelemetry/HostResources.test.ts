import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HostResources from "./HostResources.ts";

const read = Effect.gen(function* () {
  const host = yield* HostResources.HostResources;
  return yield* host.read;
}).pipe(Effect.provide(HostResources.layer.pipe(Layer.provide(NodeServices.layer))));

it.live("reports available space on the home drive", () =>
  Effect.gen(function* () {
    const sample = yield* read;
    expect(sample.homeDiskFreeBytes).toBeGreaterThanOrEqual(0);
  }),
);

it.live("still reports machine usage when the home drive cannot be read", () =>
  Effect.gen(function* () {
    const sample = yield* read.pipe(Effect.provideService(HostProcess.HomeDirectory, ""));
    expect(sample.homeDiskFreeBytes).toBeUndefined();
    expect(sample.totalMemoryBytes).toBeGreaterThan(0);
  }),
);
