import { describe, expect, it } from "vitest";
import {
  contactSchema,
  nullIfBlank,
  productSchema,
  supplierSchema,
  variantSchema,
} from "@/lib/validation/catalog";
import { userMessageForDbError } from "@/lib/db/errors";

const validProduct = {
  name: "Basmati rice",
  brand: "",
  categoryName: "",
  hsnCode: "",
  gstRate: "5",
  unitOfMeasure: "kg",
  description: "",
  isActive: true,
};

describe("product schema", () => {
  it("accepts a minimal valid product", () => {
    expect(productSchema.safeParse(validProduct).success).toBe(true);
  });

  it("requires a name", () => {
    const result = productSchema.safeParse({ ...validProduct, name: "   " });
    expect(result.success).toBe(false);
  });

  it("validates HSN digits and GST range", () => {
    expect(productSchema.safeParse({ ...validProduct, hsnCode: "1006" }).success).toBe(true);
    expect(productSchema.safeParse({ ...validProduct, hsnCode: "10A6" }).success).toBe(false);
    expect(productSchema.safeParse({ ...validProduct, gstRate: "18.5" }).success).toBe(true);
    expect(productSchema.safeParse({ ...validProduct, gstRate: "100" }).success).toBe(true);
    expect(productSchema.safeParse({ ...validProduct, gstRate: "100.5" }).success).toBe(false);
    expect(productSchema.safeParse({ ...validProduct, gstRate: "18.555" }).success).toBe(false);
  });
});

describe("variant schema", () => {
  const base = { specification: "5 kg bag", sku: "", packSize: "5", packUnit: "kg" };

  it("accepts decimal pack sizes up to three places", () => {
    expect(variantSchema.safeParse({ ...base, packSize: "0.125" }).success).toBe(true);
  });

  it("rejects zero, negative and over-precise pack sizes", () => {
    expect(variantSchema.safeParse({ ...base, packSize: "0" }).success).toBe(false);
    expect(variantSchema.safeParse({ ...base, packSize: "-1" }).success).toBe(false);
    expect(variantSchema.safeParse({ ...base, packSize: "1.2345" }).success).toBe(false);
  });
});

describe("supplier and contact schema", () => {
  const supplier = {
    name: "Chandni Chowk Wholesale",
    marketArea: "Karol Bagh",
    gstin: "07aabcu9603r1zm",
    paymentTerms: "",
    notes: "",
    isActive: true,
  };

  it("normalises GSTIN to upper case and accepts a valid one", () => {
    const parsed = supplierSchema.parse(supplier);
    expect(parsed.gstin).toBe("07AABCU9603R1ZM");
  });

  it("accepts an empty GSTIN and rejects a malformed one", () => {
    expect(supplierSchema.safeParse({ ...supplier, gstin: "" }).success).toBe(true);
    expect(supplierSchema.safeParse({ ...supplier, gstin: "123" }).success).toBe(false);
  });

  it("requires a phone or an email on every contact", () => {
    const none = { name: "Ramesh", role: "", phone: "", email: "", isPrimary: false, notes: "" };
    expect(contactSchema.safeParse(none).success).toBe(false);
    expect(contactSchema.safeParse({ ...none, phone: "+91 98100 00000" }).success).toBe(true);
    expect(contactSchema.safeParse({ ...none, email: "ramesh@example.test" }).success).toBe(true);
    expect(contactSchema.safeParse({ ...none, email: "not-an-email" }).success).toBe(false);
  });
});

describe("helpers", () => {
  it("turns blank optional text into null", () => {
    expect(nullIfBlank("   ")).toBeNull();
    expect(nullIfBlank(" Karol Bagh ")).toBe("Karol Bagh");
  });

  it("maps database errors to safe messages without leaking raw text", () => {
    expect(
      userMessageForDbError({
        code: "23505",
        message: "duplicate key value violates unique constraint products_x",
      }),
    ).toBe("A record with the same name or code already exists.");
    expect(userMessageForDbError({ code: "42501", message: "permission denied for table products" })).toBe(
      "You do not have permission to change this record.",
    );
    expect(
      userMessageForDbError({
        message: "Quotation 1 is received; its items are locked to keep price history",
      }),
    ).toBe("This record is locked to keep its price history.");
    expect(userMessageForDbError({ code: "XX000", message: "internal detail" })).toBe(
      "Could not save. Try again.",
    );
  });
});
