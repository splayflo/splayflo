const LOOPBACK_IPV4 = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

/**
 * An origin served from this machine or the local network: `localhost` and
 * its subdomains, a `.local` host (the LAN preview, `mbp.local:8443`),
 * `127.0.0.0/8`, `0.0.0.0` or `[::1]`. Something that is not a URL is not.
 */
export function isLocalOrigin(origin: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    return false;
  }
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    LOOPBACK_IPV4.test(hostname) ||
    hostname === "0.0.0.0" ||
    hostname === "[::1]"
  );
}
