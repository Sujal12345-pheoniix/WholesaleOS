import { z } from "zod";
import { parseQuantityThousandths, parseRupees } from "@/lib/money/money";

/*
 * Input rules for every commercial form. Money and quantities stay as validated text until the
 * database casts them to NUMERIC, so no binary floating point touches them on the way in.
 */

const RUPEE_RE = /^\d{1,12}(\.\d{1,2})?$/;
const QUANTITY_RE = /^\d{1,9}(\.\d{1,3})?$/;
const SIGNED_QUANTITY_RE = /^-?\d{1,9}(\.\d{1,3})?$/;
const GST_RE = /^\d{1,3}(\.\d{1,2})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PHONE_RE = /^[0-9+ -]{7,20}$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const uuid = z.uuid("Choose a valid option.");
const optionalUuid = z.union([z.literal(""), z.uuid("Choose a valid option.")]);
const date = z.string().regex(DATE_RE, "Enter a valid date.");
const optionalDate = z.union([z.literal(""), z.string().regex(DATE_RE, "Enter a valid date.")]);
const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
const optionalText = (max: number) => text(max);

const rupees = z.string().trim().regex(RUPEE_RE, "Enter an amount in rupees, up to two decimals.");
const positiveRupees = rupees.refine(
  (value) => RUPEE_RE.test(value) && parseRupees(value) > 0n,
  "Enter an amount greater than zero.",
);
const quantity = z
  .string()
  .trim()
  .regex(QUANTITY_RE, "Enter a quantity such as 5 or 2.500.")
  .refine(
    (value) => QUANTITY_RE.test(value) && parseQuantityThousandths(value) > 0n,
    "Quantity must be greater than zero.",
  );
/** Receipts may leave a line empty, meaning nothing arrived on that line. */
const quantityOrEmpty = z
  .string()
  .trim()
  .refine((value) => value === "" || QUANTITY_RE.test(value), "Enter a quantity such as 5 or 2.500.");
const gstRate = z
  .string()
  .trim()
  .regex(GST_RE, "GST must be between 0 and 100.")
  .refine((value) => parseRupees(value) <= 10000n, "GST must be between 0 and 100.");

export const quotationSchema = z.object({
  supplierId: uuid,
  reference: optionalText(80),
  quotedOn: date,
  validUntil: optionalDate,
  notes: optionalText(4000),
});
export type QuotationInput = z.infer<typeof quotationSchema>;

export const quotationItemSchema = z.object({
  productVariantId: uuid,
  quotedUnitPrice: positiveRupees,
  negotiatedUnitPrice: z
    .string()
    .trim()
    .refine((v) => v === "" || RUPEE_RE.test(v), "Enter an amount in rupees."),
  moq: quantity,
  gstRate,
  gstIncluded: z.boolean(),
  freightAmount: rupees,
  warrantyMonths: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "Enter whole months.")
    .refine((v) => Number(v) <= 120, "Warranty cannot exceed 120 months."),
  notes: optionalText(1000),
});
export type QuotationItemInput = z.infer<typeof quotationItemSchema>;

export const QUOTATION_STATUS_ACTIONS = ["received", "accepted", "rejected", "expired"] as const;
export type QuotationStatusAction = (typeof QUOTATION_STATUS_ACTIONS)[number];

export const marketVisitSchema = z.object({
  visitDate: date,
  marketArea: z.string().trim().min(1, "Enter the market area.").max(120),
  notes: optionalText(4000),
});
export type MarketVisitInput = z.infer<typeof marketVisitSchema>;

export const observationSchema = z.object({
  observedItem: z.string().trim().min(1, "Describe what you saw.").max(200),
  productVariantId: optionalUuid,
  supplierId: optionalUuid,
  observedPrice: positiveRupees,
  qualityRating: z.union([z.literal(""), z.enum(["1", "2", "3", "4", "5"])]),
  notes: optionalText(1000),
});
export type ObservationInput = z.infer<typeof observationSchema>;

export const purchaseOrderSchema = z.object({
  supplierId: uuid,
  expectedOn: optionalDate,
  notes: optionalText(2000),
});
export type PurchaseOrderInput = z.infer<typeof purchaseOrderSchema>;

export const purchaseLineSchema = z.object({
  productVariantId: uuid,
  quotationItemId: optionalUuid,
  quantity,
  unitPrice: rupees,
  gstRate,
});
export type PurchaseLineInput = z.infer<typeof purchaseLineSchema>;

export const receiptSchema = z.object({
  receivedOn: date,
  notes: optionalText(1000),
  lines: z.array(z.object({ purchaseOrderItemId: uuid, quantity: quantityOrEmpty })),
});
export type ReceiptInput = z.infer<typeof receiptSchema>;

export const PAYMENT_METHODS = ["cash", "bank_transfer", "upi", "cheque", "other"] as const;
export const paymentSchema = z.object({
  amount: positiveRupees,
  paidOn: date,
  method: z.enum(PAYMENT_METHODS, { message: "Choose how the money moved." }),
  reference: optionalText(100),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Enter the customer's name.").max(160),
  phone: z.union([z.literal(""), z.string().trim().regex(PHONE_RE, "Enter a valid phone number.")]),
  gstin: z.union([
    z.literal(""),
    z.string().trim().toUpperCase().regex(GSTIN_RE, "Enter a valid 15-character GSTIN."),
  ]),
  address: optionalText(500),
  notes: optionalText(2000),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const saleOrderSchema = z.object({
  customerId: uuid,
  saleDate: date,
  notes: optionalText(2000),
});
export type SaleOrderInput = z.infer<typeof saleOrderSchema>;

export const saleLineSchema = z.object({
  productVariantId: uuid,
  quantity,
  unitPrice: rupees,
  gstRate,
});
export type SaleLineInput = z.infer<typeof saleLineSchema>;

export const returnSchema = z.object({
  returnDate: date,
  reason: z.string().trim().min(1, "Give a reason for the return.").max(300),
  lines: z.array(z.object({ salesOrderItemId: uuid, quantity: quantityOrEmpty })),
});
export type ReturnInput = z.infer<typeof returnSchema>;

export const adjustmentSchema = z.object({
  productVariantId: uuid,
  quantity: z
    .string()
    .trim()
    .regex(SIGNED_QUANTITY_RE, "Enter a quantity such as 2, -2 or -0.500.")
    .refine((value) => {
      const magnitude = value.replace("-", "");
      return QUANTITY_RE.test(magnitude) && parseQuantityThousandths(magnitude) > 0n;
    }, "Adjustment cannot be zero."),
  note: z.string().trim().min(1, "Explain the adjustment.").max(300),
});
export type AdjustmentInput = z.infer<typeof adjustmentSchema>;

export const expenseSchema = z.object({
  expenseDate: date,
  category: z.string().trim().min(1, "Choose a category.").max(60),
  description: z.string().trim().min(1, "Describe the expense.").max(300),
  amount: positiveRupees,
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

/** Returns the first problem in a form, for server actions that re-validate the same input. */
export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the highlighted fields.";
}
