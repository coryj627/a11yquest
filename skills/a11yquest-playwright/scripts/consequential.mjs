// Same label backstop in discovery and standalone replay. Keep the
// serialized expression list stable for previously reviewed scripts.
export const consequential = [
  /\b(?:submit|send|buy|purchase|pay|delete|remove|publish|register|subscribe|unsubscribe|transfer|donate)\b/i,
  /\b(?:place|confirm|complete|finalize|cancel)\b.*\b(?:order|payment|purchase|booking|subscription|reservation)\b/i,
  /\b(?:order now|book now|sign up|create (?:an? )?account)\b/i,
];

// These whole clauses restrict what happens after arrival. A word such
// as "Article" in one of them is not a prohibited control name.
const page = '(?:the|that|this) (?:(?:linked|new|next|destination|example) page|page|destination|article|guide|example|demo)';
const there = '(?:there|on ' + page + ')';
const interaction = '(?:interact with|use|activate|click(?: on)?|press) (?:anything|(?:any )?(?:buttons|links|controls))';
export const destinationOnly = new RegExp('^(?:interact further|interact with ' + page +
  '(?: itself)?|' + interaction + ' ' + there + '|interact ' + there + ')$', 'i');
