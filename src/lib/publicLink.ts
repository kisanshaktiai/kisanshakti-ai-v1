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

/** Use a full international number when known; no number means choose a recipient. */
export function whatsAppLink(text: string, phone?: string): string {
  let number = '';
  if (phone !== undefined) {
    // Formatting is harmless, but never guess a country code or accept URL syntax.
    if (!/^[+\d\s().-]+$/.test(phone)) throw new Error('Invalid WhatsApp phone number');
    number = phone.replace(/\D/g, '');
    if (number.startsWith('00')) number = number.slice(2);
    if (!/^[1-9]\d{6,14}$/.test(number)) throw new Error('Invalid WhatsApp phone number');
  }
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** Opens WhatsApp with a text ready to send; without a number the person picks a recipient. */
export function sendOnWhatsApp(text: string, phone?: string): void {
  window.open(whatsAppLink(text, phone), '_blank', 'noopener,noreferrer');
}
