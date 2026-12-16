// Same label backstop in discovery and standalone replay. Keep the
// serialized expression list stable for previously reviewed scripts.
export const consequential = [
  /\b(?:submit|send|buy|purchase|pay|delete|remove|publish|register|subscribe|unsubscribe|transfer|donate)\b/i,
  /\b(?:place|confirm|complete|finalize|cancel)\b.*\b(?:order|payment|purchase|booking|subscription|reservation)\b/i,
  /\b(?:order now|book now|sign up|create (?:an? )?account)\b/i,
];
