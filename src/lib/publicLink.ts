/**
 * The address other people can open. The page's own address is used when it is
 * a real web address; inside an app shell or on a developer's machine the
 * address set at build time is used, and with neither there is no link.
 */
export function publicOrigin(): string | null {
  const { protocol, hostname, origin } = window.location;
  const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.local');
  if (protocol === 'https:' && !local) return origin;
  const set = import.meta.env.VITE_PUBLIC_APP_URL as string | undefined;
  return set ? set.replace(/\/+$/, '') : null;
}

export function publicLink(path: string): string | null {
  const origin = publicOrigin();
  return origin ? `${origin}${path}` : null;
}

/** Opens WhatsApp with a text ready to send; the person picks whom to send it to. */
export function sendOnWhatsApp(text: string): void {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}
