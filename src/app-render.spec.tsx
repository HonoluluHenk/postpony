import { describe, expect, it, vi } from 'vitest';
import type { JSX } from 'hono/jsx/jsx-runtime';
import { App, type ViewContext } from './app';
import { Temporal } from '@js-temporal/polyfill';
import config from './config';
import { fakeClickTT } from './lib/__test-utils__/click-tt';
import { appVersion } from './lib/app-version';
import { fixedClock, serverClock } from './lib/clock';
import { SqliteSessionStore } from './lib/session-store';
import { defaultLocale } from './locales';

const VERSION = appVersion({ version: '1.1.0' });

function createMockContext(locale = 'en-US', isPartial = false): any {
  return {
    get: vi.fn().mockReturnValue(locale),
    req: {
      param: vi.fn(),
      query: vi.fn(),
      header: vi
        .fn()
        .mockImplementation((h: string) => (h === 'HX-Request' && isPartial ? 'true' : undefined)),
      url: 'http://localhost:3000/test',
    },
  };
}

describe('App.prototype.render JSX seam', () => {
  it('returns synchronous string output from a JSX component', () => {
    const app = App.create(
      createMockContext(),
      new SqliteSessionStore(':memory:'),
      fakeClickTT(),
      serverClock,
      VERSION,
    );

    function TestComponent(): JSX.Element {
      return <div class="test-box">Hello World</div>;
    }

    const output = app.render(<TestComponent />);
    expect(typeof output).toBe('string');
    expect(output).toBe('<div class="test-box">Hello World</div>');
  });

  it('exposes ambient view values via app.view and allows spreading into component props', () => {
    const app = App.create(
      createMockContext('de-CH', true),
      new SqliteSessionStore(':memory:'),
      fakeClickTT(),
      serverClock,
      VERSION,
    );

    function ViewConsumer(props: ViewContext & { extra: string }): JSX.Element {
      return (
        <section data-partial={String(props.isPartial)} data-locale={props.locale}>
          <h1>{props.t('app_summary')}</h1>
          <span>{props.baseUrl}</span>
          <span>{props.extra}</span>
          <select>
            {props.languageOptions.map((opt) => (
              <option value={opt.code}>{opt.label}</option>
            ))}
          </select>
        </section>
      );
    }

    const output = app.render(<ViewConsumer {...app.view} extra="custom-extra" />);

    expect(output).toContain('data-partial="true"');
    expect(output).toContain('data-locale="de-CH"');
    expect(output).toContain(
      '<h1>Finde für dein verschobenes Spiel einen neuen Termin, der beiden Teams passt.</h1>',
    );
    expect(output).toContain('<span>http://localhost:3000</span>');
    expect(output).toContain('<span>custom-extra</span>');
    expect(output).toContain('<option value="de-CH">Deutsch</option>');
    expect(output).toContain('<option value="en-US">English</option>');
  });

  it('renders user-supplied markup escaped', () => {
    const app = App.create(
      createMockContext(),
      new SqliteSessionStore(':memory:'),
      fakeClickTT(),
      serverClock,
      VERSION,
    );

    function UserGreeting(props: { name: string }): JSX.Element {
      return <p>Hello, {props.name}!</p>;
    }

    const maliciousName = '<script>alert("xss")</script> & <b>bold</b>';
    const output = app.render(<UserGreeting name={maliciousName} />);

    expect(output).toBe(
      '<p>Hello, &lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &lt;b&gt;bold&lt;/b&gt;!</p>',
    );
    expect(output).not.toContain('<script>');
    expect(output).not.toContain('<b>');
  });

  it('falls back to the default locale when the context carries none', () => {
    const context = createMockContext();
    context.get = vi.fn().mockReturnValue(undefined);

    const app = App.create(
      context,
      new SqliteSessionStore(':memory:'),
      fakeClickTT(),
      serverClock,
      VERSION,
    );

    expect(app.locale).toBe(defaultLocale);
  });

  it('prefers the configured base URL over the request origin', () => {
    config.set('base-url', 'https://app.example.test');
    try {
      const app = App.create(
        createMockContext(),
        new SqliteSessionStore(':memory:'),
        fakeClickTT(),
        serverClock,
        VERSION,
      );
      expect(app.view.baseUrl).toBe('https://app.example.test');
    } finally {
      config.set('base-url', '');
    }
  });

  it('reads the footer year from the request clock, which it hands to handlers', () => {
    // 23:30 UTC on 31.12.2026 is already 2027 in Zurich.
    const clock = fixedClock(Temporal.Instant.from('2026-12-31T23:30:00Z'));
    const app = App.create(
      createMockContext(),
      new SqliteSessionStore(':memory:'),
      fakeClickTT(),
      clock,
      VERSION,
    );

    expect(app.clock()).toBe(clock);
    expect(app.view.year).toBe(2027);
  });

  it('hands the version of the running build to the views', () => {
    const app = App.create(
      createMockContext(),
      new SqliteSessionStore(':memory:'),
      fakeClickTT(),
      serverClock,
      VERSION,
    );

    expect(app.view.appVersion).toBe(VERSION);
  });
});
