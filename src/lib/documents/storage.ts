import "server-only";

import { v2 as cloudinary } from "cloudinary";

/**
 * Private file storage on Cloudinary. Files are uploaded as "authenticated" assets, so their
 * public URLs do not work; the app hands out short-lived signed links instead. The API secret
 * never leaves the server.
 *
 * Reason for Cloudinary (CLAUDE.md section 2 asks for a documented reason): price lists arrive
 * as photos and PDFs, and the owner chose Cloudinary as the place for them.
 */

export type StoredKind = "image" | "raw";

export function isStorageConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET,
  );
}

function configure(): void {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new StorageError(
      "Document storage is not configured yet. Ask the administrator to set the Cloudinary keys.",
    );
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
}

export class StorageError extends Error {}

/** Extension used for signed links and downloads, from the MIME type. */
export function extensionFor(mimeType: string): string {
  switch (mimeType) {
    case "application/pdf":
      return "pdf";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      throw new StorageError("Unsupported file type.");
  }
}

export function resourceTypeFor(mimeType: string): StoredKind {
  return mimeType === "application/pdf" ? "raw" : "image";
}

export async function uploadPrivateDocument(input: {
  bytes: Buffer;
  mimeType: string;
  publicId: string;
}): Promise<void> {
  configure();
  const dataUri = `data:${input.mimeType};base64,${input.bytes.toString("base64")}`;
  try {
    await cloudinary.uploader.upload(dataUri, {
      public_id: input.publicId,
      resource_type: resourceTypeFor(input.mimeType),
      type: "authenticated",
      overwrite: false,
    });
  } catch {
    throw new StorageError("Could not upload the file. Try again.");
  }
}

/** A signed link that expires after five minutes. Safe to show to the owner only. */
export function signedDownloadUrl(input: { publicId: string; mimeType: string }): string {
  configure();
  return cloudinary.utils.private_download_url(input.publicId, extensionFor(input.mimeType), {
    resource_type: resourceTypeFor(input.mimeType),
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + 300,
  });
}

/** Downloads the original file bytes for extraction. Only the server ever calls this. */
export async function fetchDocumentBytes(input: { publicId: string; mimeType: string }): Promise<Buffer> {
  const response = await fetch(signedDownloadUrl(input));
  if (!response.ok) throw new StorageError("Could not read the file from storage.");
  return Buffer.from(await response.arrayBuffer());
}

/** Removes an asset, used only to roll back an upload whose database record could not be saved. */
export async function deletePrivateDocument(input: { publicId: string; mimeType: string }): Promise<void> {
  configure();
  await cloudinary.uploader.destroy(input.publicId, {
    resource_type: resourceTypeFor(input.mimeType),
    type: "authenticated",
    invalidate: true,
  });
}
