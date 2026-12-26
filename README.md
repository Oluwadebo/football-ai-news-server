# Football AI News Server

Express and MongoDB backend for the Football AI News site. It discovers football stories from RSS feeds, generates article content and images with Gemini, stores generated images in Cloudinary, and serves articles to the frontend.

## Requirements

- Node.js 22 or later
- MongoDB connection string
- Google Gemini API key with access to the configured text and image models
- Cloudinary account for storing generated images
- Football-data.org API key for live standings and dynamic football targets

## Setup

From this directory, install dependencies and create a local environment file:

```powershell
npm install
Copy-Item .env.example .env
```

Edit `.env` and configure the required values:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `ADMIN_PASSWORD` | Password for admin endpoints; the Basic Auth username is `admin` |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GEMINI_IMAGE_MODEL` | Image model; defaults to `gemini-nano-banana-3` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `FOOTBALL_DATA_API_KEY` | Football-data.org API key |
| `FRONTEND_URL` | Allowed frontend origin for CORS |
| `PORT` | HTTP port; defaults to `5000` |
| `NODE_ENV` | Runtime environment |

Keep `.env` private and do not commit it.

## Run

```powershell
npm run dev
```

For production:

```powershell
npm start
```

The server connects to MongoDB before listening for requests. Automation is stored in MongoDB and defaults to enabled when no setting exists. When enabled, the server runs an initial cycle shortly after startup and then runs hourly. A startup cycle can create multiple Gemini image requests and use API quota.

## Image generation

The automation flow scores RSS stories, generates article text with `gemini-2.5-flash`, and creates a football editorial image with `GEMINI_IMAGE_MODEL`. The generated image is uploaded to Cloudinary, and its URL is saved as the article's `imageUrl`.

If Gemini image generation or the Cloudinary upload fails, the server logs the failure and uses the shared football image fallback. New articles use that same fallback if they are created without an image URL. The frontend also replaces missing or known placeholder URLs with a football-themed fallback.

Changing the image model does not regenerate images already stored on existing articles. Existing records must be updated or regenerated separately.

## API routes

Public routes:

- `GET /api/articles?page=1&limit=12` — list articles
- `GET /api/articles/:id` — fetch one article
- `GET /api/standings/:leagueName` — fetch league standings
- `POST /api/discover-news` — discover and queue RSS stories

Admin routes require HTTP Basic Auth with username `admin` and the password configured by `ADMIN_PASSWORD`:

- `GET /api/admin/articles` — list published articles
- `DELETE /api/admin/articles/:id` — delete a published article
- `GET /api/admin/pending` — list pending stories
- `POST /api/admin/publish-pending/:id` — publish a pending story
- `POST /api/admin/toggle-automation` — enable or disable automation
- `GET /api/admin/automation-status` — read automation status
- `POST /api/admin/run-now` — run an automation cycle
- `DELETE /api/articles/:id` — delete a published article

Use HTTPS for admin requests in production. Never put `ADMIN_PASSWORD` in frontend source code or a frontend build-time environment variable.
