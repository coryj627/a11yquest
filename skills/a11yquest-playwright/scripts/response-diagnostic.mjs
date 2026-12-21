// Only explain a rejection already made by the guest guard. Never include
// the response, status code, address, field values or body in the receipt.
export function diagnoseResponse(stage, { headers, statusCode }) {
  if (stage === 'headers') {
    if (headers.refresh) return 'refresh';
    const disposition = headers['content-disposition'];
    if (!disposition) return 'encoding';
    if (/^inline\s*(?:;|$)/i.test(disposition)) return 'inlineDisposition';
    if (/^attachment\s*(?:;|$)/i.test(disposition)) return 'attachmentDisposition';
    return 'disposition';
  }
  if (stage !== 'format') return stage;
  if ([301, 302, 303, 307, 308].includes(statusCode)) return 'redirectStatus';
  if ([401, 403].includes(statusCode)) return 'accessDenied';
  if (statusCode === 404) return 'notFound';
  if (statusCode === 429) return 'rateLimit';
  if (statusCode !== 200) return 'status';
  if (headers.location) return 'location';
  return headers['content-type'] ? 'mediaType' : 'missingType';
}
