// #325. The default group comparison still stops at two documents.
// Only the disconnected five-action trial can opt into the third one.
// The normal navigation guard matches each pending click before this
// route can look up a URL. Require a new document for each transition.
export function queueJourney(insert) {
  insert('interactive', '      const deliver = await ids.hold(route);', [
    "      requireScope(native?.from === 2, 'unverified', resource);",
    '      if (counts.firstVisit.documents > 0) {',
    "        if (kind === 'document') {",
    '          requireScope(counts.firstVisit.documents < 3 && target.href !== start &&',
    "            target.href !== lastDocument, 'navigation', resource);",
    '        } else {',
    "          requireScope(counts.firstVisit.documents === 1, 'unverified', resource);",
    '        }',
    '      }',
  ].join('\n'));
  insert('interactive', '  const trial = await firstVisit(', '  let lastDocument;');
  insert('interactive',
    '        check(trace.documents === 0 ? url === start : trace.documents === 1 && complete() && url !== start);',
    '        check(trace.documents === 0 ? url === start : trace.documents <= 2 && complete() && url !== start);', '');
  // Pin the original response as usual. Make the intermediate document
  // inert too. The existing dialog policy protects the final document
  // and verifies native mode before allowing either dialog interaction.
  insert('interactive', '      trial.verify(target.href, kind, response);', [
    "      if (kind === 'document') {",
    "        lastDocument = target.href;",
    '        if (counts.firstVisit.documents === 1) {',
    '          response.headers[\'content-security-policy\'] += ", script-src \'none\'; connect-src \'none\'";',
    '        }',
    '      }',
  ].join('\n'));
}
