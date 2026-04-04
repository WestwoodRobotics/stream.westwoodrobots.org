/**
 * R2 Upload Worker
 * 
 * This Cloudflare Worker handles large file uploads directly to R2,
 * bypassing the backend server to avoid size limits.
 * 
 * Endpoints:
 * - PUT /upload/:slug/:filename - Upload a file to R2
 * - GET /presign/:slug/:filename - Get a presigned URL for upload (alternative)
 * - DELETE /delete/:slug/:filename - Delete a file from R2
 * - GET /exists/:slug/:filename - Check if a file exists
 */

export interface Env {
  STREAMCACHE: R2Bucket;
  UPLOAD_SECRET: string;
  ALLOWED_ORIGINS: string;
}

// CORS headers helper
function corsHeaders(request: Request, env: Env): HeadersInit {
  const origin = request.headers.get('Origin') || '';
  const allowedOrigins = env.ALLOWED_ORIGINS?.split(',') || [];
  
  // Check if origin is allowed
  const isAllowed = allowedOrigins.some(allowed => 
    origin === allowed.trim() || allowed.trim() === '*'
  );
  
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : allowedOrigins[0] || '*',
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Upload-Secret',
    'Access-Control-Max-Age': '86400',
  };
}

// Verify upload secret
function verifySecret(request: Request, env: Env): boolean {
  const secret = request.headers.get('X-Upload-Secret');
  return secret === env.UPLOAD_SECRET;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    
    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(request, env),
      });
    }

    // Parse route
    const uploadMatch = path.match(/^\/upload\/([^\/]+)\/(.+)$/);
    const deleteMatch = path.match(/^\/delete\/([^\/]+)\/(.+)$/);
    const existsMatch = path.match(/^\/exists\/([^\/]+)\/(.+)$/);

    try {
      // PUT /upload/:slug/:filename - Upload file to R2
      if (request.method === 'PUT' && uploadMatch) {
        const [, slug, filename] = uploadMatch;
        
        // Verify secret
        if (!verifySecret(request, env)) {
          return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' },
          });
        }

        // Construct R2 key: videos/{slug}/{filename}
        const key = `videos/${slug}/${filename}`;
        
        // Get content type from header or guess from filename
        const contentType = request.headers.get('Content-Type') || 
          getContentType(filename);

        console.log(`[R2 Worker] Uploading ${key} (${contentType})`);

        // Stream the request body directly to R2
        await env.STREAMCACHE.put(key, request.body, {
          httpMetadata: {
            contentType,
          },
        });

        const publicUrl = `https://pub-f437ea8a81e146ad984d5e469fb35c40.r2.dev/${key}`;

        return new Response(JSON.stringify({ 
          success: true, 
          key,
          url: publicUrl,
          message: 'File uploaded successfully'
        }), {
          status: 200,
          headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' },
        });
      }

      // DELETE /delete/:slug/:filename - Delete file from R2
      if (request.method === 'DELETE' && deleteMatch) {
        const [, slug, filename] = deleteMatch;
        
        if (!verifySecret(request, env)) {
          return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' },
          });
        }

        const key = `videos/${slug}/${filename}`;
        await env.STREAMCACHE.delete(key);

        return new Response(JSON.stringify({ 
          success: true, 
          message: 'File deleted successfully'
        }), {
          status: 200,
          headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' },
        });
      }

      // GET /exists/:slug/:filename - Check if file exists
      if (request.method === 'GET' && existsMatch) {
        const [, slug, filename] = existsMatch;
        const key = `videos/${slug}/${filename}`;
        
        const object = await env.STREAMCACHE.head(key);
        
        return new Response(JSON.stringify({ 
          exists: !!object,
          size: object?.size,
          uploaded: object?.uploaded?.toISOString(),
        }), {
          status: 200,
          headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' },
        });
      }

      // GET / - Health check
      if (request.method === 'GET' && path === '/') {
        return new Response(JSON.stringify({ 
          status: 'ok',
          service: 'r2-upload-worker',
          timestamp: new Date().toISOString(),
        }), {
          status: 200,
          headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' },
        });
      }

      // 404 for unknown routes
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' },
      });

    } catch (error: any) {
      console.error('[R2 Worker] Error:', error);
      return new Response(JSON.stringify({ 
        error: 'Internal server error',
        message: error.message 
      }), {
        status: 500,
        headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json' },
      });
    }
  },
};

// Helper to guess content type from filename
function getContentType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase();
  const types: Record<string, string> = {
    'mp4': 'video/mp4',
    'mov': 'video/quicktime',
    'avi': 'video/x-msvideo',
    'mkv': 'video/x-matroska',
    'webm': 'video/webm',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'gif': 'image/gif',
    'webp': 'image/webp',
  };
  return types[ext || ''] || 'application/octet-stream';
}
