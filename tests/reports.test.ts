import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildReportPdfBuffer } from "../src/modules/reports/pdf-generator";
import { formatFiltersSummary } from "../src/modules/reports/reports.service";
import {
  exportReportQuerySchema,
  reportFilterSchema,
} from "../src/modules/reports/reports.validation";

describe("reports validation & PDF generation", () => {
  it("accepts valid report filters and rejects reversed date ranges", () => {
    const valid = reportFilterSchema.safeParse({
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      bloodGroup: "O+",
      district: "Dhaka",
      status: "pending",
    });
    assert.equal(valid.success, true);

    const reversed = reportFilterSchema.safeParse({
      startDate: "2026-12-31",
      endDate: "2026-01-01",
    });
    assert.equal(reversed.success, false);

    const badDate = reportFilterSchema.safeParse({ startDate: "not-a-date" });
    assert.equal(badDate.success, false);

    const badGroup = reportFilterSchema.safeParse({ bloodGroup: "Z+" });
    assert.equal(badGroup.success, false);
  });

  it("validates export category enum and defaults to overview", () => {
    const def = exportReportQuerySchema.safeParse({});
    assert.equal(def.success, true);
    if (def.success) {
      assert.equal(def.data.category, "overview");
    }

    assert.equal(
      exportReportQuerySchema.safeParse({ category: "invalid" }).success,
      false
    );
  });

  it("formats filter summary accurately", () => {
    assert.equal(formatFiltersSummary({}), "All time (no filters)");
    assert.equal(
      formatFiltersSummary({ bloodGroup: "A+", district: "Dhaka" }),
      "Blood: A+ | District: Dhaka"
    );
  });

  it("generates a valid PDF 1.4 binary buffer with empty-state text and page numbers", () => {
    const buf = buildReportPdfBuffer({
      title: "Platform Overview Report",
      subtitle: "Verified database summary",
      generatedAt: "2026-12-31 00:00 UTC",
      filtersSummary: "All time (no filters)",
      metrics: [{ label: "Total Donors", value: "12" }],
      tables: [
        {
          title: "District Statistics",
          headers: ["District", "Requests", "Verified"],
          rows: [],
        },
      ],
    });

    const text = buf.toString("utf8");
    assert.ok(text.startsWith("%PDF-1.4"));
    assert.ok(text.includes("%%EOF"));
    assert.ok(text.includes("HemoLink"));
    assert.ok(text.includes("Page 1 of 1"));
    assert.ok(text.includes("No data available for the selected filters."));
  });
});
