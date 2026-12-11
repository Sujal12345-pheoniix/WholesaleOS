import { describe, expect, it } from "vitest";
import {
  adjustmentSchema,
  customerSchema,
  observationSchema,
  paymentSchema,
  purchaseLineSchema,
  quotationItemSchema,
  receiptSchema,
  returnSchema,
  saleLineSchema,
} from "@/lib/validation/commerce";

const UUID = "11111111-1111-4111-8111-111111111111";

const goodLine = {
  productVariantId: UUID,
  quotedUnitPrice: "310.50",
  negotiatedUnitPrice: "",
  moq: "10",
  gstRate: "5",
  gstIncluded: false,
  freightAmount: "0",
  warrantyMonths: "0",
  notes: "",
};

describe("money inputs", () => {
  it("accepts rupees with up to two decimals and rejects anything else", () => {
    expect(quotationItemSchema.safeParse(goodLine).success).toBe(true);
    for (const bad of ["12.345", "-5", "abc", "1,000", ""]) {
      expect(quotationItemSchema.safeParse({ ...goodLine, quotedUnitPrice: bad }).success, bad).toBe(false);
    }
  });

  it("refuses a zero price where a price must be positive", () => {
    expect(quotationItemSchema.safeParse({ ...goodLine, quotedUnitPrice: "0" }).success).toBe(false);
    expect(
      paymentSchema.safeParse({ amount: "0.00", paidOn: "2026-12-01", method: "cash", reference: "" })
        .success,
    ).toBe(false);
  });

  it("allows freight of zero but not a negative freight", () => {
    expect(quotationItemSchema.safeParse({ ...goodLine, freightAmount: "0" }).success).toBe(true);
    expect(quotationItemSchema.safeParse({ ...goodLine, freightAmount: "-1" }).success).toBe(false);
  });

  it("keeps GST between 0 and 100 with at most two decimals", () => {
    expect(quotationItemSchema.safeParse({ ...goodLine, gstRate: "100" }).success).toBe(true);
    expect(quotationItemSchema.safeParse({ ...goodLine, gstRate: "100.01" }).success).toBe(false);
    expect(quotationItemSchema.safeParse({ ...goodLine, gstRate: "12.5" }).success).toBe(true);
  });

  it("caps warranty at 120 months", () => {
    expect(quotationItemSchema.safeParse({ ...goodLine, warrantyMonths: "120" }).success).toBe(true);
    expect(quotationItemSchema.safeParse({ ...goodLine, warrantyMonths: "121" }).success).toBe(false);
  });
});

describe("quantity inputs", () => {
  it("accepts up to three decimals for a quantity and refuses zero", () => {
    expect(
      purchaseLineSchema.safeParse({
        productVariantId: UUID,
        quotationItemId: "",
        quantity: "2.500",
        unitPrice: "1",
        gstRate: "0",
      }).success,
    ).toBe(true);
    expect(
      purchaseLineSchema.safeParse({
        productVariantId: UUID,
        quotationItemId: "",
        quantity: "2.5004",
        unitPrice: "1",
        gstRate: "0",
      }).success,
    ).toBe(false);
    expect(
      purchaseLineSchema.safeParse({
        productVariantId: UUID,
        quotationItemId: "",
        quantity: "0",
        unitPrice: "1",
        gstRate: "0",
      }).success,
    ).toBe(false);
  });

  it("treats an empty receipt line as nothing received, but refuses a negative one", () => {
    const base = { receivedOn: "2026-12-01", notes: "" };
    expect(
      receiptSchema.safeParse({ ...base, lines: [{ purchaseOrderItemId: UUID, quantity: "" }] }).success,
    ).toBe(true);
    expect(
      receiptSchema.safeParse({ ...base, lines: [{ purchaseOrderItemId: UUID, quantity: "-1" }] }).success,
    ).toBe(false);
  });

  it("allows a signed adjustment but never a zero one", () => {
    expect(
      adjustmentSchema.safeParse({ productVariantId: UUID, quantity: "-2", note: "Damaged" }).success,
    ).toBe(true);
    expect(
      adjustmentSchema.safeParse({ productVariantId: UUID, quantity: "0", note: "Damaged" }).success,
    ).toBe(false);
    expect(
      adjustmentSchema.safeParse({ productVariantId: UUID, quantity: "-0.500", note: "Damaged" }).success,
    ).toBe(true);
  });

  it("requires an explanation for a stock adjustment", () => {
    expect(adjustmentSchema.safeParse({ productVariantId: UUID, quantity: "2", note: "   " }).success).toBe(
      false,
    );
  });

  it("requires the returned quantity lines and a reason", () => {
    const result = returnSchema.safeParse({ returnDate: "2026-12-01", reason: "", lines: [] });
    expect(result.success).toBe(false);
  });

  it("refuses a sale line without a positive quantity", () => {
    expect(
      saleLineSchema.safeParse({ productVariantId: UUID, quantity: "", unitPrice: "100", gstRate: "5" })
        .success,
    ).toBe(false);
  });
});

describe("contact and identity inputs", () => {
  it("validates Indian GSTINs and normalises case", () => {
    const base = { name: "Sharma Store", phone: "", address: "", notes: "" };
    expect(customerSchema.safeParse({ ...base, gstin: "07aabcs1429b1zb" }).success).toBe(true);
    expect(customerSchema.safeParse({ ...base, gstin: "07AABCS1429B" }).success).toBe(false);
    expect(customerSchema.safeParse({ ...base, gstin: "" }).success).toBe(true);
  });

  it("accepts a phone number and refuses letters in it", () => {
    const base = { name: "Sharma Store", gstin: "", address: "", notes: "" };
    expect(customerSchema.safeParse({ ...base, phone: "+91 98100 00000" }).success).toBe(true);
    expect(customerSchema.safeParse({ ...base, phone: "call me" }).success).toBe(false);
  });

  it("allows an observation with no product or seller linked", () => {
    expect(
      observationSchema.safeParse({
        observedItem: "5 kg basmati",
        productVariantId: "",
        supplierId: "",
        observedPrice: "310",
        qualityRating: "",
        notes: "",
      }).success,
    ).toBe(true);
  });
});
