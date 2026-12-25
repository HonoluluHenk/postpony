import { expect } from 'vitest';

/**
 * The page announces exactly this message, once, to screen readers. A partial must
 * wrap the status element in `<hx-partial>`, a full page must not contain any.
 */
export function expectAnnounced(html: string, message: string): void {
  const status = `<p id="clipboard-status" class="visually-hidden" role="status">${message}</p>`;
  expect(html.match(/id="clipboard-status"/g)).toHaveLength(1);
  if (html.includes('<html')) {
    expect(html).toContain(status);
    expect(html).not.toContain('<hx-partial');
    return;
  }
  expect(html).toContain(`<hx-partial hx-target="#clipboard-status">${status}</hx-partial>`);
}
