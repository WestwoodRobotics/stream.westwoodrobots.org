const mongoose = require('mongoose');
require('../dist/models');
const { canonicalSeasonName } = require('../dist/utils/seasons');

const apply = process.argv.includes('--apply');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/streamcache');
  const Stream = mongoose.model('Stream');
  const streams = await Stream.find({}, { id: 1, slug: 1, 'eventInfo.season': 1, 'eventInfo.date': 1 }).lean();

  let changed = 0;
  for (const stream of streams) {
    const current = stream.eventInfo?.season;
    const next = canonicalSeasonName(current, stream.eventInfo?.date);
    if (current === next) continue;
    changed += 1;
    console.log(`${stream.slug || stream.id}: "${current}" -> "${next}"`);
    if (apply) {
      await Stream.updateOne({ _id: stream._id }, { $set: { 'eventInfo.season': next } });
    }
  }

  console.log(`${changed} of ${streams.length} streams ${apply ? 'updated' : 'would change (dry run, pass --apply to write)'}`);
  await mongoose.disconnect();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
