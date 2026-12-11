/**
 * Result shape returned by Server Actions. Errors are messages safe to show to the user.
 * `T` adds extra data on success, for example the id of a created record.
 */
export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };
