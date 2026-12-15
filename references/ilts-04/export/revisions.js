// This module runs before Playwright opens a browser, and via npm run verify.
// It guards against drift after extraction. Check the archive's origin separately.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';

function read(name, expected) {
  const url = new URL(name, import.meta.url);
  if (!lstatSync(url).isFile()) throw new Error('Expected a regular file for ' + name);
  const bytes = readFileSync(url);
  if (createHash('sha256').update(bytes).digest('hex') !== expected) {
    throw new Error(name + ' changed. Extract the original archive into a fresh folder.');
  }
  return bytes;
}

const inventory = JSON.parse(read('inventory.json', 'INVENTORY_SHA256'));
let journey;
for (const [file, digest] of Object.entries(inventory.files)) {
  const bytes = read(file, digest);
  if (file === 'pitch.json') journey = JSON.parse(bytes).journey;
}
if (process.env.ILTS04_ASSIST) {
  throw new Error('Clear ILTS04_ASSIST before independent replay.');
}

const topic = journey.variables.topic.value;
if (import.meta.main) console.log(`Verified pitch@${journey.revision} with prepare-pitch@1. Change Topic to ${topic}, then Cancel.`);
export default [{
  revision: journey.revision, topic,
  ...(journey.parent && { parent: journey.parent.revision }),
}];
