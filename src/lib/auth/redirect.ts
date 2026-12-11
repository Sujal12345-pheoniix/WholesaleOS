/**
 * Only allow same-site relative paths after login, to prevent open redirects.
 * Kept out of the "use server" module because those may export only async functions.
 */
export function safeNextPath(value: FormDataEntryValue | string | null): string {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  return value;
}
