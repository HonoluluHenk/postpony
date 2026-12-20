import config from '../config';
import type { pino as Pino } from 'pino';

// ponytail: pino pulls in node:stream, so it must never run on Cloudflare
// Workers: the Worker build marks it external (vite.config.ts) and workerd is
// recognised by its user agent, since it also reports `process.versions.node`.
// Under Node pino loads dynamically; a failed import is swallowed. A
// console-based logger backs the export until pino resolves, and remains the
// only logger on Workers.
export type LogFields = Record<string, unknown>;

export interface AppLogger {
  info(fields: LogFields, msg?: string): void;

  warn(fields: LogFields, msg?: string): void;

  error(fields: LogFields, msg?: string): void;
}

/**
 * One flat object per log line: Workers Logs indexes the fields of a single
 * logged object, so `sessionId` etc. stay filterable. An Error becomes its
 * stack, which JSON serialization would otherwise drop.
 */
export function logEntry(fields: LogFields, msg?: string): LogFields {
  const flat = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      value instanceof Error ? (value.stack ?? String(value)) : value,
    ]),
  );
  return { ...flat, msg };
}

export const consoleLogger: AppLogger = {
  info: (fields, msg) => {
    console.log(logEntry(fields, msg));
  },
  warn: (fields, msg) => {
    console.warn(logEntry(fields, msg));
  },
  error: (fields, msg) => {
    console.error(logEntry(fields, msg));
  },
};

/**
 * Builds the pino-backed logger for a Node runtime. Exported so the debug/info
 * and transport selection can be unit-tested without waiting for the dynamic
 * `pino` import to resolve.
 */
export function buildPinoLogger(pinoModule: { default: typeof Pino }): AppLogger {
  const pino = pinoModule.default;
  const isDev = config.get('env') === 'development';
  return pino({
    level: isDev ? 'debug' : 'info',
    ...(isDev ? { transport: { target: 'pino/file', options: { destination: 1 } } } : {}),
  });
}

// The app tsconfig has no DOM lib; Workers and recent Node expose this global.
declare const navigator: {
  readonly userAgent: string;
};
const isWorkerd = 'navigator' in globalThis && navigator.userAgent === 'Cloudflare-Workers';
const isNode = typeof process !== 'undefined' && !!process.versions.node && !isWorkerd;

let current: AppLogger = consoleLogger;

/**
 * Replaces the active logger backend. Kept as an explicit seam so runtimes can
 * install their own transport (and tests can verify delegation deterministically
 * instead of racing the async pino import).
 */
export function installLogger(loggerImpl: AppLogger): void {
  current = loggerImpl;
}

if (isNode) {
  const pinoModule = 'pino';
  import(pinoModule).then(
    (m) => {
      // A non-literal import() is typed `any`; the specifier above names the module.
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
      current = buildPinoLogger(m as { default: typeof Pino });
    },
    () => undefined,
  );
}

export const logger: AppLogger = {
  info: (fields, msg) => {
    current.info(fields, msg);
  },
  warn: (fields, msg) => {
    current.warn(fields, msg);
  },
  error: (fields, msg) => {
    current.error(fields, msg);
  },
};
