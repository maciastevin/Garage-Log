import { describe, expect, it } from "vitest";
import { connectorRunsToLogs, parseGarminCsv } from "./garmin";

const run = { id: "garmin-20261201063104", date: "2026-12-01", title: "Tulsa Running", distanceMi: 2, durationMin: 21, avgHr: 142 };

describe("connectorRunsToLogs", () => {
  it("reads runs from a plain, structured or text payload", () => {
    const plain = connectorRunsToLogs({ runs: [run] }, "T");
    expect(plain).toEqual([{ ...run, kind: "run", createdAt: "T", source: "garmin" }]);
    expect(connectorRunsToLogs({ structuredContent: { runs: [run] } })).toHaveLength(1);
    expect(connectorRunsToLogs({ content: [{ type: "text", text: JSON.stringify({ runs: [run] }) }] })).toHaveLength(1);
  });
  it("skips malformed runs and rejects unknown shapes", () => {
    expect(connectorRunsToLogs({ runs: [{ ...run, id: "x" }, { ...run, distanceMi: 0 }] })).toEqual([]);
    expect(() => connectorRunsToLogs({ hello: 1 })).toThrow();
  });
  it("uses the same id as the CSV import for the same run", () => {
    const csv = 'Activity Type,Date,Title,Distance,Time,Avg HR\nRunning,2026-12-01 06:31:04,Tulsa Running,2.00,00:21:00,142\n';
    expect(parseGarminCsv(csv, "mi")[0].id).toBe(connectorRunsToLogs({ runs: [run] })[0].id);
  });
});
