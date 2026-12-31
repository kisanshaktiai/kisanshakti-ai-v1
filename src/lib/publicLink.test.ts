import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendOnWhatsApp, whatsAppLink } from './publicLink';

afterEach(() => vi.restoreAllMocks());

describe('WhatsApp links', () => {
  it('opens a known international number using wa.me and digits only', () => {
    expect(whatsAppLink('', '+91 (90000) 00001')).toBe('https://wa.me/919000000001');
    expect(whatsAppLink('', '0091 90000 00001')).toBe('https://wa.me/919000000001');
  });

  it('preserves multilingual messages, line breaks and embedded links', () => {
    const text = 'माझे कार्ड 🌾\nhttps://app.test/work?x=1&y=2';
    const url = new URL(whatsAppLink(text, '+919000000001'));
    expect(url.pathname).toBe('/919000000001');
    expect(url.searchParams.get('text')).toBe(text);
  });

  it('keeps recipient selection for shares that have no destination number', () => {
    expect(whatsAppLink('My card')).toBe('https://wa.me/?text=My%20card');
  });

  it.each(['', '+', '00000', '123', 'https://evil.test', '+919000000001?text=other', '1234567890123456'])('rejects an invalid explicit phone: %s', (phone) => {
    expect(() => whatsAppLink('Hello', phone)).toThrow('Invalid WhatsApp phone number');
  });

  it('opens the requested chat with the message and a protected new tab', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    sendOnWhatsApp('Hello', '+91 90000 00001');
    expect(open).toHaveBeenCalledWith('https://wa.me/919000000001?text=Hello', '_blank', 'noopener,noreferrer');
  });
});