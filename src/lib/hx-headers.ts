/** The htmx request headers the server reads (htmx 1.9). */
export const HxRequestHeader = {
  Request: 'HX-Request',
  CurrentUrl: 'HX-Current-URL',
} as const;

export type HxRequestHeader = (typeof HxRequestHeader)[keyof typeof HxRequestHeader];

/** The htmx response headers the server sends (htmx 1.9). */
export const HxResponseHeader = {
  Redirect: 'HX-Redirect',
  Refresh: 'HX-Refresh',
  Retarget: 'HX-Retarget',
  Reswap: 'HX-Reswap',
  PushUrl: 'HX-Push-Url',
} as const;

export type HxResponseHeader = (typeof HxResponseHeader)[keyof typeof HxResponseHeader];
