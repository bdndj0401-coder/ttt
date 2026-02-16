import cors from "cors";
import express from "express";
import crypto from "node:crypto";
import { getRecommendations } from "./recommender.js";

const app = express();

const MAX_DESCRIPTION_LENGTH = 400;
const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

const createHttpError = (status, message, details) => {
  const error = new Error(message);
  error.status = status;
  error.details = details;
  return error;
};

const sanitizeDescription = (value = "") => {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, MAX_DESCRIPTION_LENGTH);
};

const validatePhotoPayload = ({ photoName, photoDataUrl }) => {
  if (typeof photoName !== "string" || !photoName.trim()) {
    throw createHttpError(400, "`photoName` is required.");
  }

  if (typeof photoDataUrl !== "string" || !photoDataUrl.startsWith("data:image/")) {
    throw createHttpError(400, "`photoDataUrl` must be an image data URL.");
  }

  const match = photoDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw createHttpError(400, "`photoDataUrl` must be a valid base64 data URL.");
  }

  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType)) {
    throw createHttpError(415, "Unsupported image format.", {
      allowedFormats: ALLOWED_IMAGE_MIME_TYPES
    });
  }

  const base64Data = match[2];
  const approximateBytes = Math.ceil((base64Data.length * 3) / 4);
  if (approximateBytes > MAX_PHOTO_BYTES) {
    throw createHttpError(413, "Image is too large.", {
      maxBytes: MAX_PHOTO_BYTES
    });
  }

  return {
    fileName: photoName.trim().slice(0, 180),
    mimeType,
    approximateBytes
  };
};

app.use(cors());
app.use(express.json({ limit: "12mb" }));

app.get("/", (req, res) => {
  res.json({
    message: "Instagram song suggester API is running",
    endpoints: ["POST /api/recommendations"]
  });
});

app.post("/api/recommendations", (req, res, next) => {
  try {
    const requestId = crypto.randomUUID();
    const { photoName, photoDataUrl, description } = req.body || {};

    const photo = validatePhotoPayload({ photoName, photoDataUrl });
    const sanitizedDescription = sanitizeDescription(description);

    const recommendation = getRecommendations({
      fileName: photo.fileName,
      description: sanitizedDescription
    });

    res.json({
      requestId,
      fileName: photo.fileName,
      mimeType: photo.mimeType,
      fileSizeApprox: photo.approximateBytes,
      descriptionUsed: sanitizedDescription,
      ...recommendation
    });
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  const status = Number.isInteger(error.status) ? error.status : 500;
  const response = {
    error: error.message || "Unexpected server error"
  };

  if (error.details) {
    response.details = error.details;
  }

  if (status >= 500) {
    console.error("Unhandled API error", error);
  }

  res.status(status).json(response);
});

const port = process.env.PORT || 5050;

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});
