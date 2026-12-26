// app-handler.spec.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { fakeClickTT } from './lib/__test-utils__/click-tt';
import { appVersion } from './lib/app-version';
import { serverClock } from './lib/clock';
import { AppError } from './lib/errors';
import { SqliteSessionStore } from './lib/session-store';

const mockContext = {
  get: vi.fn(),
  req: {
    param: (_name: string): string | undefined => undefined,
    query: (_name: string): string | undefined => undefined,
    header: (_name: string): string | undefined => undefined,
  },
} as any; // Mocked Context object

describe('App.requireParam', () => {
  function createApp(mockedContext: any): App {
    return App.create(
      mockedContext,
      new SqliteSessionStore(':memory:'),
      fakeClickTT(),
      serverClock,
      appVersion({ version: '1.1.0' }),
    );
  }

  beforeEach(() => {
    vi.resetAllMocks();
    mockContext.req.param = (_name: string): string | undefined => undefined;
    mockContext.req.query = (_name: string): string | undefined => undefined;
    mockContext.req.header = (_name: string): string | undefined => undefined;
    mockContext.get.mockReturnValue('en-US');
  });

  it('should return the parameter value when it exists', () => {
    mockContext.req.param = (_name: string): string => 'value';
    const app = createApp(mockContext);

    const result = app.requireParam('testParam');

    expect(result).toBe('value');
  });

  it('should transform the parameter value when a transform function is provided', () => {
    mockContext.req.param = (_name: string): string => '123';
    const app = createApp(mockContext);

    const result = app.requireParam('testParam', (value) => Number(value));

    expect(result).toBe(123);
    expect(typeof result).toBe('number');
  });

  it('should throw a AppError if the parameter is missing', () => {
    mockContext.req.param = (_name: string): string | undefined => undefined;
    const app = createApp(mockContext);

    expect(() => app.requireParam('missingParam')).toThrow(
      new AppError('Missing required parameter: missingParam'),
    );
  });

  describe('Localization', () => {
    it('should use locale from context', () => {
      mockContext.get.mockReturnValue('de-CH');
      const app = createApp(mockContext);
      expect(app.locale).toBe('de-CH');
      expect(mockContext.get).toHaveBeenCalledWith('locale');
    });

    it('should translate keys correctly', () => {
      mockContext.get.mockReturnValue('en-US');
      const appEn = createApp(mockContext);
      expect(appEn.t('app_summary')).toBe(
        'Find a date both teams can make for your postponed match.',
      );

      mockContext.get.mockReturnValue('de-CH');
      const appDe = createApp(mockContext);
      expect(appDe.t('app_summary')).toBe(
        'Finde für dein verschobenes Spiel einen neuen Termin, der beiden Teams passt.',
      );
    });

    it('should handle parameters in translations', () => {
      mockContext.get.mockReturnValue('en-US');
      const app = createApp(mockContext);
      expect(app.t('missing_param', { name: 'foo' })).toBe('Missing required parameter: foo');
    });

    it('should set isPartial based on HX-Request header', () => {
      mockContext.req.header = (name: string): string | undefined =>
        name === 'HX-Request' ? 'true' : undefined;

      const app = createApp(mockContext);
      expect(app.isPartial).toBe(true);

      mockContext.req.header = (): string | undefined => undefined;
      const appFull = createApp(mockContext);
      expect(appFull.isPartial).toBe(false);
    });
  });
});
