/**
 * Turns a Postgres / PostgREST error into a message that is safe and useful to show.
 * Raw database text is never shown to the user, because it can expose schema details.
 */
export type DbErrorLike = { code?: string; message?: string } | null | undefined;

export function userMessageForDbError(error: DbErrorLike): string {
  switch (error?.code) {
    // P0001 is raised only by our own business-rule triggers and functions, with a message written for users.
    case "P0001":
      return error.message || "That change is not allowed.";
    case "P0002":
      return "The record was not found. It may have been removed.";
    case "23505":
      return "A record with the same name or code already exists.";
    case "23503":
      return "This record is linked to other records, so the change was refused.";
    case "23514":
      return "A value is outside the allowed range. Check the highlighted fields.";
    case "42501":
      return "You do not have permission to change this record.";
    case "PGRST116":
      return "The record was not found. It may have been removed.";
    default:
      return error?.message?.includes("locked to keep price history")
        ? "This record is locked to keep its price history."
        : "Could not save. Try again.";
  }
}
