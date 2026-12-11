/** Result shape returned by Server Actions. Errors are messages safe to show to the user. */
export type ActionResult = { ok: true } | { ok: false; error: string };
