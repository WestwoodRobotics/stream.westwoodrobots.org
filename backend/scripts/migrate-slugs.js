const mongoose = require('mongoose');
require('../dist/models');  // Load models after transpilation

const StreamModel = mongoose.model('Stream');

const slugify = (s) => {
  return s.toString().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150);
};

async function migrateStreamSlugs() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/streamcache');
    console.log('Connected to MongoDB');

    const totalCountBefore = await StreamModel.countDocuments();
    console.log(`Total streams before deletion: ${totalCountBefore}`);
    
    await StreamModel.deleteMany({});
    console.log('All streams deleted');
    
    const totalCountAfter = await StreamModel.countDocuments();
    console.log(`Total streams after deletion: ${totalCountAfter}`);

    for (const stream of streams) {
      const baseTitle = (stream.title || `${stream.eventInfo?.eventCode || 'stream'}-${stream.id}`).toString();
      let desiredSlug = slugify(baseTitle);

      // Ensure slug uniqueness
      let slugCollision = await StreamModel.findOne({ slug: desiredSlug, _id: { $ne: stream._id } }).lean();
      if (slugCollision) {
        desiredSlug = `${desiredSlug}-${Date.now()}`;
      }

      stream.slug = desiredSlug;
      await stream.save();
      console.log(`Added slug "${desiredSlug}" to stream ${stream.id}`);
    }

    console.log('Migration complete');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

migrateStreamSlugs();