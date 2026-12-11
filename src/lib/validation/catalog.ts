import { z } from "zod";

/*
 * Input schemas for products, variants, suppliers and contacts.
 * Values stay as strings where the database stores exact numbers, so no float is ever used.
 * Normalisation (empty string -> null, trimming) happens in the mapping helpers below.
 */

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be ${max} characters or fewer.`);

const requiredText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label.toLowerCase()}.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

const decimalString = /^\d{1,11}(\.\d{1,3})?$/;
const gstString = /^(\d{1,2}(\.\d{1,2})?|100(\.0{1,2})?)?$/;

export const productSchema = z.object({
  name: requiredText(200, "Product name"),
  brand: optionalText(120, "Brand"),
  categoryName: optionalText(120, "Category"),
  hsnCode: z
    .string()
    .trim()
    .regex(/^([0-9]{4,8})?$/, "HSN code must be 4 to 8 digits."),
  gstRate: z.string().trim().regex(gstString, "GST rate must be between 0 and 100, up to two decimals."),
  unitOfMeasure: requiredText(30, "Unit of measure"),
  description: optionalText(2000, "Description"),
  isActive: z.boolean(),
});
export type ProductInput = z.infer<typeof productSchema>;

export const variantSchema = z.object({
  specification: requiredText(200, "Specification"),
  sku: optionalText(60, "SKU"),
  packSize: z
    .string()
    .trim()
    .regex(decimalString, "Pack size must be a positive number with up to three decimals.")
    .refine((value) => Number(value) > 0, "Pack size must be greater than zero."),
  packUnit: requiredText(30, "Pack unit"),
});
export type VariantInput = z.infer<typeof variantSchema>;

const gstinPattern = /^([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/;
const phonePattern = /^(\+?[0-9][0-9 -]{6,18}[0-9])?$/;

export const supplierSchema = z.object({
  name: requiredText(200, "Supplier name"),
  marketArea: optionalText(120, "Market area"),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(gstinPattern, "GSTIN must be 15 characters in the standard format."),
  paymentTerms: optionalText(300, "Payment terms"),
  notes: optionalText(4000, "Notes"),
  isActive: z.boolean(),
});
export type SupplierInput = z.infer<typeof supplierSchema>;

export const contactSchema = z
  .object({
    name: requiredText(120, "Contact name"),
    role: optionalText(80, "Role"),
    phone: z.string().trim().regex(phonePattern, "Enter a valid phone number."),
    email: z
      .string()
      .trim()
      .max(254)
      .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address."),
    isPrimary: z.boolean(),
    notes: optionalText(1000, "Notes"),
  })
  .refine((value) => value.phone !== "" || value.email !== "", {
    message: "Enter a phone number or an email address.",
    path: ["phone"],
  });
export type ContactInput = z.infer<typeof contactSchema>;

/** Converts an empty optional string to null for the database. */
export function nullIfBlank(value: string): string | null {
  return value.trim() === "" ? null : value.trim();
}
