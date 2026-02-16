# Instagram Photo → Song & Caption Recommender

A reliable full-stack app that takes:
- a **photo** (required)
- a **description** (optional)

Then returns:
- **Top 10 ranked songs** for Instagram
- **one featured song**
- **caption suggestion**
- **playable trending segment** per song (start offset + duration)

## Reliability Improvements

- Strict request validation (`photoName`, base64 data URL, supported MIME types, size limit).
- Safe description sanitization and deterministic ranking (stable tie-breaks).
- Structured API errors with proper status codes.
- Frontend guards for type/size validation before upload.
- Request cancellation support and playback timer cleanup.

## Requirements

- Node.js 18+

## Run API

```bash
cd api
npm install
npm run dev
```

API runs on `http://localhost:5050`.

Endpoint:

- `POST /api/recommendations` (JSON)
  - `photoName` (required string)
  - `photoDataUrl` (required base64 image data URL)
  - `description` (optional string)

Supported image formats:
- `image/jpeg`
- `image/png`
- `image/webp`
- `image/heic`

Maximum image size: **6 MB**.

## Run Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173` and calls API at `http://localhost:5050`.

Optional override:

```bash
VITE_API_URL=http://localhost:5050 npm run dev
```

## Quick API Test (without UI)

```bash
curl -s -X POST http://localhost:5050/api/recommendations \
  -H 'Content-Type: application/json' \
  -d '{
    "photoName":"sunset.jpg",
    "photoDataUrl":"data:image/jpeg;base64,ZmFrZQ==",
    "description":"sunset beach walk with friends"
  }'
```

> Note: the example uses fake base64 data just to show payload structure.
