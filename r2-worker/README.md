# R2 Upload Worker

A Cloudflare Worker for uploading large video files directly to R2, bypassing backend server limits.

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure wrangler.toml
The `wrangler.toml` is already configured with:
- R2 bucket binding: `streamcache`
- Allowed origins for CORS

### 3. Set the upload secret
```bash
npx wrangler secret put UPLOAD_SECRET
# Enter a strong secret when prompted
```

### 4. Deploy
```bash
npm run deploy
```

### 5. Note your worker URL
After deploying, you'll get a URL like:
```
https://r2-upload-worker.<your-subdomain>.workers.dev
```

## Usage

### Upload a file
```bash
curl -X PUT \
  -H "X-Upload-Secret: YOUR_SECRET" \
  -H "Content-Type: video/quicktime" \
  --data-binary @video.mov \
  "https://r2-upload-worker.xxx.workers.dev/upload/my-stream-slug/my-stream-slug.mov"
```

### Check if file exists
```bash
curl "https://r2-upload-worker.xxx.workers.dev/exists/my-stream-slug/my-stream-slug.mov"
```

### Delete a file
```bash
curl -X DELETE \
  -H "X-Upload-Secret: YOUR_SECRET" \
  "https://r2-upload-worker.xxx.workers.dev/delete/my-stream-slug/my-stream-slug.mov"
```

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| PUT | `/upload/:slug/:filename` | Upload a file to R2 |
| GET | `/exists/:slug/:filename` | Check if file exists |
| DELETE | `/delete/:slug/:filename` | Delete a file |
| GET | `/` | Health check |

## File Structure in R2

Files are stored at:
```
videos/{slug}/{filename}
```

For example, uploading to `/upload/my-event/my-event.mov` stores the file at:
```
videos/my-event/my-event.mov
```

## Local Development

```bash
npm run dev
```

This starts a local dev server at `http://localhost:8787`.

## Workflow for Large Files

1. Create a stream entry via the website with a small placeholder video
2. Note the slug (e.g., `my-event`)
3. Upload your large file directly to R2 using this worker:
   ```bash
   curl -X PUT \
     -H "X-Upload-Secret: YOUR_SECRET" \
     -H "Content-Type: video/quicktime" \
     --data-binary @large-video.mov \
     "https://r2-upload-worker.xxx.workers.dev/upload/my-event/my-event.mov"
   ```
4. The website will automatically serve the new video
