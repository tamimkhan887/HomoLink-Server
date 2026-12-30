import type { RequestHandler } from "express";
import multer from "multer";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  hasValidImageMagicBytes,
  MAX_AVATAR_SIZE_BYTES,
} from "./upload.validation";

const storage = multer.memoryStorage();

const avatarMulter = multer({
  storage,
  limits: {
    fileSize: MAX_AVATAR_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    if (
      (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.mimetype)
    ) {
      callback(null, true);
      return;
    }
    callback(
      new AppError(
        "Unsupported file type. Please upload a PNG, JPEG, or WebP image.",
        415
      )
    );
  },
}).single("avatar");

export const uploadAvatarMiddleware: RequestHandler = (req, res, next) => {
  avatarMulter(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof AppError) {
      next(error);
      return;
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        next(new AppError("Image exceeds the 2MB maximum size limit.", 413));
        return;
      }
      next(new AppError("Invalid image upload payload.", 400));
      return;
    }

    next(new AppError("Unable to process uploaded image.", 400));
  });
};

interface ImgbbApiResponse {
  success?: boolean;
  data?: {
    display_url?: string;
    url?: string;
  };
}

/**
 * Uploads a validated image buffer to ImgBB using the server-only API key.
 * Never logs or exposes IMGBB_API_KEY.
 */
export async function uploadImageToImgbb(
  buffer: Buffer,
  fileName: string
): Promise<string> {
  if (!env.imgbbApiKey) {
    throw new AppError(
      "Image upload service is not configured on the server.",
      503
    );
  }

  if (buffer.length === 0) {
    throw new AppError("Uploaded image file is empty.", 400);
  }

  if (!hasValidImageMagicBytes(buffer)) {
    throw new AppError(
      "Uploaded file content does not match a supported image format.",
      415
    );
  }

  const formData = new FormData();
  formData.append("image", buffer.toString("base64"));
  formData.append("name", fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64));

  const endpoint = `https://api.imgbb.com/1/upload?key=${encodeURIComponent(env.imgbbApiKey)}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      body: formData,
    });
  } catch {
    throw new AppError("Image hosting service is temporarily unavailable.", 502);
  }

  if (!response.ok) {
    throw new AppError("Failed to upload image to hosting provider.", 502);
  }

  const payload = (await response.json()) as ImgbbApiResponse;
  const imageUrl = payload.data?.display_url ?? payload.data?.url;

  if (!payload.success || !imageUrl || !imageUrl.startsWith("https://")) {
    throw new AppError("Image provider returned an invalid response.", 502);
  }

  return imageUrl;
}
