// @vitest-environment jsdom
import { ProviderDriverKind, ProviderInstanceId, type ServerProvider } from "@t3tools/contracts";
import { formatAsOf } from "@t3tools/shared/usageLimits";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

const state = vi.hoisted(() => ({ clear: vi.fn(), refresh: vi.fn() }));
vi.mock("@effect/atom-react", () => ({ useAtomValue: () => true }));
vi.mock("../../state/use-atom-command", () => ({ useAtomCommand: () => state.clear }));
vi.mock("../../state/server", () => ({
  serverEnvironment: {
    hostResources: () => true,
    refreshProviders: { permissionAtom: () => true },
  },
}));
vi.mock("../../state/query", () => ({
  useEnvironmentQuery: () => ({
    data: {
      cpuUtilization: 0.32,
      cpuCount: 8,
      totalMemoryBytes: 24 * 1024 ** 3,
      availableMemoryBytes: 5.5 * 1024 ** 3,
      homeDiskFreeBytes: 0,
    },
    refresh: state.refresh,
  }),
}));
vi.mock("../../state/session", () => ({ useEnvironmentScope: () => true }));
vi.mock("../../hooks/useSettings", () => ({ usePrimarySettings: () => "locale" }));
vi.mock("../../hooks/useNowMinute", () => ({ useNowMinute: () => "2026-11-03T20:00" }));

import { ThreadDetailsMachineUsage, ThreadDetailsUsage } from "./ThreadDetailsUsage";
import { EnvironmentId } from "@t3tools/contracts";

it("shows the shared recent forecast in the limit row details", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const provider: ServerProvider = {
    instanceId: ProviderInstanceId.make("claudeAgent"),
    driver: ProviderDriverKind.make("claudeAgent"),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-11-03T20:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits: {
      checkedAt: "2026-11-03T20:00:00.000Z",
      windows: [
        {
          id: "weekly",
          kind: "weekly",
          label: "Weekly",
          usedPercent: 87,
          recentPercentPerHour: 12,
          resetsAt: "2026-11-04T06:00:00.000Z",
        },
      ],
    },
  };
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () =>
      root.render(
        <ThreadDetailsUsage
          environmentId={EnvironmentId.make("qa")}
          providerInstanceId={provider.instanceId}
          providers={[provider]}
          sources={[]}
        />,
      ),
    );
    expect(container.textContent).toContain("Runs out");
    const trigger = container.querySelector<HTMLElement>('[aria-label^="Runs out:"]');
    expect(trigger).not.toBeNull();
    await act(async () => trigger!.focus());
    expect(document.body.textContent).toContain("At the last hour's pace you'll run out");

    for (const usedPercent of [99.6, 100]) {
      await act(async () =>
        root.render(
          <ThreadDetailsUsage
            environmentId={EnvironmentId.make("qa")}
            providerInstanceId={provider.instanceId}
            providers={[
              {
                ...provider,
                usageLimits: {
                  ...provider.usageLimits!,
                  windows: [{ ...provider.usageLimits!.windows[0]!, usedPercent, limited: false }],
                },
              },
            ]}
            sources={[]}
          />,
        ),
      );
      expect(container.textContent).toContain("<1% left");
    }
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});

it("shows and clears remembered credit exhaustion without quota windows", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const provider: ServerProvider = {
    instanceId: ProviderInstanceId.make("muse"),
    driver: ProviderDriverKind.make("muse"),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-11-03T20:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
    recentFailure: {
      kind: "billing_error",
      outOfCredit: true,
      occurredAt: "2026-11-03T19:00:00.000Z",
      message: "Budget exhausted.",
    },
  };
  function Probe() {
    const [current, setCurrent] = useState(provider);
    state.clear.mockImplementation(async () => {
      const { recentFailure: _failure, ...healthy } = provider;
      setCurrent(healthy);
    });
    return (
      <ThreadDetailsUsage
        environmentId={EnvironmentId.make("qa")}
        providerInstanceId={provider.instanceId}
        providers={[current]}
        sources={[]}
      />
    );
  }
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    act(() => root.render(<Probe />));
    expect(container.textContent).toContain("Out of credit since");
    expect(container.textContent).toContain(": Budget exhausted.");
    const clear = [...container.querySelectorAll("button")].find(
      (button) => button.textContent === "Clear",
    )!;
    await act(async () => clear.click());
    expect(container.textContent).not.toContain("Out of credit");
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});

it("shows saved limit windows with one reading timestamp and falls back to Unavailable without windows", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const checkedAt = "2026-11-03T19:41:00.000Z";
  const limits = {
    checkedAt,
    unavailable: { reason: "probeFailed" },
    windows: [
      { id: "session", kind: "session", label: "Session", usedPercent: 30 },
      { id: "weekly", kind: "weekly", label: "Weekly", usedPercent: 45 },
    ],
  } satisfies NonNullable<ServerProvider["usageLimits"]>;
  const provider: ServerProvider = {
    instanceId: ProviderInstanceId.make("claudeAgent"),
    driver: ProviderDriverKind.make("claudeAgent"),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt,
    models: [],
    slashCommands: [],
    skills: [],
  };
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = (usageLimits: ServerProvider["usageLimits"]) =>
    act(() =>
      root.render(
        <ThreadDetailsUsage
          environmentId={EnvironmentId.make("qa")}
          providerInstanceId={provider.instanceId}
          providers={[{ ...provider, usageLimits }]}
          sources={[]}
        />,
      ),
    );
  try {
    render(limits);
    expect(container.textContent).toContain("Session70% left");
    expect(container.textContent).toContain("Weekly55% left");
    expect(container.textContent).toContain(
      `Reading ${formatAsOf(Date.parse(checkedAt), Date.parse("2026-11-03T20:00:00Z"))}`,
    );
    expect(container.textContent.match(/Reading as of/g)).toHaveLength(1);
    expect(container.textContent).not.toContain("Unavailable");

    render({ ...limits, windows: [] });
    expect(container.textContent).toContain("Unavailable");
    expect(container.textContent).not.toContain("Reading as of");
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});

it("shows machine usage and refreshes only while visible and mounted", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () =>
      root.render(<ThreadDetailsMachineUsage environmentId={EnvironmentId.make("qa")} />),
    );
    expect(container.textContent).toContain("32%");
    expect(container.textContent).toContain("18.5 / 24 GB");
    expect(container.textContent).toContain("0 B free");
    vi.advanceTimersByTime(10_000);
    expect(state.refresh).toHaveBeenCalledTimes(1);
    hidden.mockReturnValue(true);
    vi.advanceTimersByTime(20_000);
    expect(state.refresh).toHaveBeenCalledTimes(1);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(state.refresh).toHaveBeenCalledTimes(2);
    await act(async () => root.render(null));
    vi.advanceTimersByTime(10_000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(state.refresh).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
    hidden.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
