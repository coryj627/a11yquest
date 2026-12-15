import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// One reviewed change to pitch@1. Keep the embedded sequence pin intact.
const original = JSON.parse(readFileSync(new URL('pitch.json', import.meta.url)));
// The pilot has a fixed route. Reject even a well-formed change to the pin,
// bindings or stopping point before running the scripts for this definition.
const approved = '824ea5eeae626308bdc7acf917d608b9dd7867123f20730bdaf7d7bfaaa0fbe4';
if (createHash('sha256').update(JSON.stringify(original)).digest('hex') !== approved) {
  throw new Error('Restore the reviewed pitch@1 definition and prepare-pitch@1 sequence before replay.');
}
const updated = structuredClone(original);
updated.journey.parent = { id: 'pitch', revision: 1 };
updated.journey.revision = 2;
updated.journey.variables.topic.value = 'Product question';

export const definitions = [original, updated];
export default definitions.map(({ journey }) => ({
  revision: journey.revision,
  topic: journey.variables.topic.value,
  ...(journey.parent && { parent: journey.parent.revision }),
}));
