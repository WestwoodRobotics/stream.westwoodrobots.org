#!/usr/bin/env node
/**
 * Migration script to fix localhost URLs in the database
 * Run with: node scripts/fix-localhost-urls.js
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('MONGODB_URI not set in environment');
  process.exit(1);
}

async function fixUrls() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    const db = mongoose.connection.db;
    const streams = db.collection('streams');

    // Find streams with localhost URLs
    const localhostStreams = await streams.find({
      $or: [
        { videoUrl: { $regex: /^http:\/\/localhost/ } },
        { thumbnailUrl: { $regex: /^http:\/\/localhost/ } }
      ]
    }).toArray();

    console.log(`Found ${localhostStreams.length} streams with localhost URLs`);

    for (const stream of localhostStreams) {
      const updates = {};
      
      if (stream.videoUrl && stream.videoUrl.startsWith('http://localhost')) {
        updates.videoUrl = stream.videoUrl.replace(/^http:\/\/localhost:\d+/, '');
        console.log(`  ${stream.slug || stream.id}: videoUrl ${stream.videoUrl} -> ${updates.videoUrl}`);
      }
      
      if (stream.thumbnailUrl && stream.thumbnailUrl.startsWith('http://localhost')) {
        updates.thumbnailUrl = stream.thumbnailUrl.replace(/^http:\/\/localhost:\d+/, '');
        console.log(`  ${stream.slug || stream.id}: thumbnailUrl ${stream.thumbnailUrl} -> ${updates.thumbnailUrl}`);
      }

      if (Object.keys(updates).length > 0) {
        await streams.updateOne({ _id: stream._id }, { $set: updates });
      }
    }

    console.log('Done!');
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await mongoose.disconnect();
  }
}

fixUrls();
