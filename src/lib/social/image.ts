// Crops and downsizes profile pictures before upload: a 12 MP phone photo would
// otherwise be sent whole and look soft as a 96 px avatar.
export type ProfileImageKind = "avatar" | "banner";

const SIZES: Record<ProfileImageKind, { width: number; height: number }> = {
  avatar: { width: 512, height: 512 },
  banner: { width: 1500, height: 500 },
};

function toFile(blob: Blob, kind: ProfileImageKind): File {
  return new File([blob], `${kind}-${Date.now()}.jpg`, { type: "image/jpeg" });
}

/**
 * Center-crops to the right aspect ratio and re-encodes as JPEG. Animated GIFs
 * and anything the browser cannot decode are returned untouched.
 */
export async function processProfileImage(file: File, kind: ProfileImageKind): Promise<File> {
  if (typeof document === "undefined") return file;
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;

  const { width, height } = SIZES[kind];
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  try {
    const targetRatio = width / height;
    const sourceRatio = bitmap.width / bitmap.height;
    let cropWidth = bitmap.width;
    let cropHeight = bitmap.height;
    let offsetX = 0;
    let offsetY = 0;

    if (sourceRatio > targetRatio) {
      cropWidth = Math.round(bitmap.height * targetRatio);
      offsetX = Math.round((bitmap.width - cropWidth) / 2);
    } else {
      cropHeight = Math.round(bitmap.width / targetRatio);
      offsetY = Math.round((bitmap.height - cropHeight) / 2);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, offsetX, offsetY, cropWidth, cropHeight, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (!blob) return file;
    // Never make a small file bigger than the original.
    if (blob.size > file.size * 1.15 && file.type === "image/jpeg") return file;
    return toFile(blob, kind);
  } finally {
    bitmap.close();
  }
}
