// @vitest-environment node
// Tests of traceLine() with a fake Langfuse: no keys, no network.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { traceLine } from "@/lib/cast/trace";
import type { TracedLine } from "@/lib/live/report";

const calls = vi.hoisted(() => ({
  observations: [] as {
    name: string;
    attributes: Record<string, unknown>;
    options: Record<string, unknown>;
    ended: Date | null;
    trace: Record<string, unknown> | undefined;
  }[],
  configured: true,
  attributesNow: undefined as Record<string, unknown> | undefined,
}));

vi.mock("@/lib/ai/langfuse", () => ({
  isLangfuseConfigured: () => calls.configured,
  traceParent: async (id: string) => ({
    traceId: `trace-of-${id}`,
    spanId: "span",
    traceFlags: 1,
  }),
}));

vi.mock("@langfuse/tracing", () => ({
  propagateAttributes: <T>(params: Record<string, unknown>, fn: () => T): T => {
    calls.attributesNow = params;
    try {
      return fn();
    } finally {
      calls.attributesNow = undefined;
    }
  },
  startObservation: (
    name: string,
    attributes: Record<string, unknown>,
    options: Record<string, unknown>,
  ) => {
    const record = {
      name,
      attributes,
      options,
      ended: null as Date | null,
      trace: calls.attributesNow,
    };
    calls.observations.push(record);
    return { end: (when: Date) => void (record.ended = when) };
  },
}));

function line(broadcastId: string, n: number): TracedLine {
  return {
    broadcastId,
    gameId: "g1",
    line: n,
    kind: "play",
    energy: "HUGE",
    update: `[HUGE MOMENT, go wild] Ada and Bo, line ${n}.`,
    transcript: "What a swing!",
    usage: {},
    sentAt: "2026-12-01T10:00:00.000Z",
    firstAudioAt: "2026-12-01T10:00:00.850Z",
    endedAt: "2026-12-01T10:00:06.000Z",
    latencyMs: 850,
    audioSeconds: 6,
    model: "gemini-3.8-live",
    voice: "Charon",
    persona: "Vasu",
    tokens: { input: 500, output: 190, total: 690 } as TracedLine["tokens"],
    cost: { input: 0.001, output: 0.002, total: 0.003 } as TracedLine["cost"],
  };
}

describe("traceLine", () => {
  beforeEach(() => {
    calls.observations.length = 0;
    calls.configured = true;
  });

  it("sends nothing without Langfuse keys", async () => {
    calls.configured = false;
    await traceLine(line("b-1", 1));
    expect(calls.observations).toHaveLength(0);
  });

  it("sends one commentary-line generation for each line", async () => {
    await traceLine(line("b-1", 1));
    await traceLine(line("b-1", 2));
    expect(calls.observations).toHaveLength(2);
    for (const o of calls.observations) {
      expect(o.name).toBe("commentary-line");
      expect(o.options.asType).toBe("generation");
    }
  });

  it("puts the lines of one broadcast in one trace, named broadcast, with a session", async () => {
    await traceLine(line("b-1", 1));
    await traceLine(line("b-1", 2));
    await traceLine(line("b-2", 1));
    const [a, b, c] = calls.observations;
    expect(a.options.parentSpanContext).toEqual(b.options.parentSpanContext);
    expect(c.options.parentSpanContext).not.toEqual(
      a.options.parentSpanContext,
    );
    expect(a.trace).toEqual({ sessionId: "b-1", traceName: "broadcast" });
    expect(c.trace).toEqual({ sessionId: "b-2", traceName: "broadcast" });
  });

  it("gives the model, what was said, tokens, cost and metadata", async () => {
    const l = line("b-1", 3);
    await traceLine(l);
    const { attributes } = calls.observations[0];
    expect(attributes.model).toBe("gemini-3.8-live");
    expect(attributes.input).toBe(l.update);
    expect(attributes.output).toBe(l.transcript);
    expect(attributes.usageDetails).toEqual(l.tokens);
    expect(attributes.costDetails).toEqual(l.cost);
    expect(attributes.metadata).toEqual({
      gameId: "g1",
      line: 3,
      energy: "HUGE",
      persona: "Vasu",
      voice: "Charon",
      latencyMs: 850,
      audioSeconds: 6,
    });
  });

  it("times the line from the update sent to the usage, with the first audio between", async () => {
    await traceLine(line("b-1", 1));
    const o = calls.observations[0];
    expect(o.options.startTime).toEqual(new Date("2026-12-01T10:00:00.000Z"));
    expect(o.attributes.completionStartTime).toEqual(
      new Date("2026-12-01T10:00:00.850Z"),
    );
    expect(o.ended).toEqual(new Date("2026-12-01T10:00:06.000Z"));
  });

  it("leaves out the first-audio time when no audio came", async () => {
    await traceLine({ ...line("b-1", 1), firstAudioAt: null, latencyMs: null });
    const o = calls.observations[0];
    expect(o.attributes).not.toHaveProperty("completionStartTime");
    expect(o.attributes.metadata).toMatchObject({ latencyMs: null });
  });
});
