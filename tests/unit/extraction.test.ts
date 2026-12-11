import { describe, expect, it } from "vitest";
import { parseModelJson, validateLines } from "@/lib/documents/parse";

describe("reading the model's answer", () => {
  it("finds the JSON even when the reply has extra text or a code fence", () => {
    const reply =
      'Here you go:\n```json\n{"lines":[{"description":"Basmati","specification":null,"pack_unit":null,"unit_price":"310","gst_rate":null,"moq":null,"notes":null}]}\n```';
    const raw = parseModelJson(reply) as { lines: unknown[] };
    expect(raw.lines).toHaveLength(1);
  });

  it("rejects an answer that is not a list of lines", () => {
    expect(() => parseModelJson("no json here")).toThrow(/did not return a list/);
    expect(() => validateLines({ rows: [] })).toThrow(/no list of lines/);
  });

  it("keeps valid lines and drops invalid ones, without inventing values", () => {
    const { lines, dropped } = validateLines({
      lines: [
        {
          description: "Mobile cover blue",
          specification: "Redmi Note 13",
          pack_unit: "piece",
          unit_price: "45.5",
          gst_rate: "18",
          moq: "10",
          notes: null,
        },
        {
          description: "",
          specification: null,
          pack_unit: null,
          unit_price: "10",
          gst_rate: null,
          moq: null,
          notes: null,
        },
        {
          description: "Tiffin box",
          specification: null,
          pack_unit: null,
          unit_price: "-5",
          gst_rate: null,
          moq: null,
          notes: null,
        },
        {
          description: "Steel plate",
          specification: null,
          pack_unit: null,
          unit_price: null,
          gst_rate: null,
          moq: null,
          notes: null,
        },
      ],
    });
    expect(dropped).toBe(2);
    expect(lines.map((line) => line.description)).toEqual(["Mobile cover blue", "Steel plate"]);
    expect(lines[1].unit_price).toBeNull();
  });

  it("refuses a price with more than two decimals", () => {
    const { lines, dropped } = validateLines({
      lines: [
        {
          description: "Rice",
          specification: null,
          pack_unit: null,
          unit_price: "310.123",
          gst_rate: null,
          moq: null,
          notes: null,
        },
      ],
    });
    expect(lines).toHaveLength(0);
    expect(dropped).toBe(1);
  });
});
