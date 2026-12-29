/**
 * Content-Security-Policy for every page. foliate-js renders book sections in same-origin
 * `blob:` iframes with `allow-scripts` (its sandbox can't be relied on), and those documents
 * inherit this policy. So scripts may only come from our own origin ('self') or carry the
 * per-request nonce that Next.js puts on its own inline scripts. A book's inline <script>,
 * its on* attributes and blob: script URLs are all blocked (foliate-js README, "Security").
 */
export function contentSecurityPolicy(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // React's dev tooling needs eval; production doesn't.
    `script-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-eval'" : ""}`,
    // Books bring their own <style> and style="" attributes, and foliate injects styles too.
    "style-src 'self' 'unsafe-inline' blob:",
    "img-src 'self' blob: data:",
    "font-src 'self' blob: data:",
    "media-src 'self' blob: data:",
    "connect-src 'self' blob: data:",
    // The book's pages are blob: iframes.
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // 'self', not 'none': the book's blob: iframes inherit this policy, and WebKit (all iOS
    // browsers) then refuses to show them inside our own page. Other sites still can't frame us.
    "frame-ancestors 'self'",
  ].join("; ");
}
