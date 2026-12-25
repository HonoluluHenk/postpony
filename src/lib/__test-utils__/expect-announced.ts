import { expect } from 'vitest';

/**
 * The page announces exactly this message, once, to screen readers. A partial must
 * carry the status element out-of-band, a full page must not.
 */
export function expectAnnounced(html: string, message: string): void {
  const oob = html.includes('<html') ? '' : ' hx-swap-oob="true"';
  expect(html.match(/id="clipboard-status"/g)).toHaveLength(1);
  expect(html).toContain(
    `<p id="clipboard-status" class="visually-hidden" role="status"${oob}>${message}</p>`,
  );
}
