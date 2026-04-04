/**
 * Quick R2 connectivity test
 * Run: node scripts/test-r2.js
 * 
 * Optional: node scripts/test-r2.js /path/to/video.mp4
 * This will upload an actual video file to test large file handling.
 */

require('dotenv').config();

const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { Upload } = require('@aws-sdk/lib-storage');
const fs = require('fs');
const path = require('path');

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL;

console.log('\n🔍 Checking R2 configuration...\n');

// Check env vars
const missing = [];
if (!R2_ACCOUNT_ID) missing.push('R2_ACCOUNT_ID');
if (!R2_ACCESS_KEY_ID) missing.push('R2_ACCESS_KEY_ID');
if (!R2_SECRET_ACCESS_KEY) missing.push('R2_SECRET_ACCESS_KEY');
if (!R2_BUCKET_NAME) missing.push('R2_BUCKET_NAME');
if (!R2_PUBLIC_URL) missing.push('R2_PUBLIC_URL');

if (missing.length > 0) {
  console.log('❌ Missing environment variables:');
  missing.forEach(v => console.log(`   - ${v}`));
  console.log('\nAdd these to your .env file and try again.\n');
  process.exit(1);
}

console.log('✅ All R2 environment variables are set');
console.log(`   Account ID: ${R2_ACCOUNT_ID.slice(0, 8)}...`);
console.log(`   Bucket: ${R2_BUCKET_NAME}`);
console.log(`   Public URL: ${R2_PUBLIC_URL}`);

// Create client
const client = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

async function testBasicUpload() {
  const testKey = `test/r2-test-${Date.now()}.txt`;
  const testContent = `R2 test at ${new Date().toISOString()}`;
  
  console.log('\n📤 Uploading test file...');
  
  try {
    // Upload test file
    await client.send(new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: testKey,
      Body: testContent,
      ContentType: 'text/plain',
    }));
    
    const publicUrl = `${R2_PUBLIC_URL.replace(/\/$/, '')}/${testKey}`;
    console.log(`✅ Upload successful!`);
    console.log(`   Key: ${testKey}`);
    console.log(`   URL: ${publicUrl}`);
    
    // Try to fetch it
    console.log('\n🌐 Verifying public access...');
    const response = await fetch(publicUrl);
    if (response.ok) {
      const body = await response.text();
      console.log(`✅ Public access works! Content: "${body}"`);
    } else {
      console.log(`⚠️  Public access returned ${response.status}`);
      console.log('   Make sure your bucket has public access enabled in Cloudflare dashboard.');
    }
    
    // Clean up
    console.log('\n🗑️  Cleaning up test file...');
    await client.send(new DeleteObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: testKey,
    }));
    console.log('✅ Test file deleted');
    
    return true;
  } catch (error) {
    console.error('\n❌ R2 test failed:', error.message);
    if (error.Code === 'AccessDenied' || error.name === 'AccessDenied') {
      console.log('\n   Check that your API token has the correct permissions.');
    }
    if (error.Code === 'NoSuchBucket') {
      console.log(`\n   Bucket "${R2_BUCKET_NAME}" not found. Check the bucket name.`);
    }
    return false;
  }
}

async function testVideoUpload(filePath) {
  console.log(`\n🎬 Testing video upload: ${filePath}`);
  
  if (!fs.existsSync(filePath)) {
    console.log(`❌ File not found: ${filePath}`);
    return false;
  }
  
  const stats = fs.statSync(filePath);
  const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
  const fileName = path.basename(filePath);
  const testKey = `test/video-test-${Date.now()}-${fileName}`;
  
  console.log(`   File size: ${fileSizeMB} MB`);
  console.log(`   Destination: ${testKey}`);
  
  try {
    const fileStream = fs.createReadStream(filePath);
    
    // Use multipart upload for large files
    const upload = new Upload({
      client,
      params: {
        Bucket: R2_BUCKET_NAME,
        Key: testKey,
        Body: fileStream,
        ContentType: 'video/mp4',
      },
      partSize: 100 * 1024 * 1024, // 100MB parts
      queueSize: 4, // 4 concurrent uploads
    });
    
    upload.on('httpUploadProgress', (progress) => {
      const percent = progress.loaded && progress.total 
        ? ((progress.loaded / progress.total) * 100).toFixed(1)
        : '?';
      process.stdout.write(`\r   Upload progress: ${percent}%    `);
    });
    
    console.log('\n📤 Starting multipart upload...');
    const startTime = Date.now();
    await upload.done();
    const uploadTime = ((Date.now() - startTime) / 1000).toFixed(1);
    
    console.log(`\n✅ Video uploaded successfully in ${uploadTime}s!`);
    
    const publicUrl = `${R2_PUBLIC_URL.replace(/\/$/, '')}/${testKey}`;
    console.log(`   URL: ${publicUrl}`);
    
    // Verify it exists
    console.log('\n🌐 Verifying public access...');
    const response = await fetch(publicUrl, { method: 'HEAD' });
    if (response.ok) {
      console.log(`✅ Video is publicly accessible!`);
      console.log(`   Content-Length: ${response.headers.get('content-length')} bytes`);
      console.log(`   Content-Type: ${response.headers.get('content-type')}`);
    } else {
      console.log(`⚠️  Public access returned ${response.status}`);
    }
    
    // Ask whether to delete
    console.log('\n⚠️  Note: The test video was NOT deleted.');
    console.log(`   To delete it manually, run:`);
    console.log(`   aws s3 rm s3://${R2_BUCKET_NAME}/${testKey} --endpoint-url https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`);
    
    return true;
  } catch (error) {
    console.error('\n❌ Video upload failed:', error.message);
    return false;
  }
}

async function main() {
  // Run basic test first
  const basicSuccess = await testBasicUpload();
  
  if (!basicSuccess) {
    process.exit(1);
  }
  
  // Check if a file path was provided
  const filePath = process.argv[2];
  if (filePath) {
    const videoSuccess = await testVideoUpload(filePath);
    if (!videoSuccess) {
      process.exit(1);
    }
  }
  
  console.log('\n🎉 R2 is configured correctly! You can upload videos.\n');
}

main();
