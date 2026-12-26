/** The request headers of an htmx request the server reads; `Build` is our own. */
export const HxRequestHeader = {
  Request: 'HX-Request',
  CurrentUrl: 'HX-Current-URL',
  /** The build of the page that sends the request (`AppVersion.build`). */
  Build: 'PostPony-Build',
} as const;

export type HxRequestHeader = (typeof HxRequestHeader)[keyof typeof HxRequestHeader];

/** The htmx response headers the server sends. */
export const HxResponseHeader = {
  Redirect: 'HX-Redirect',
  Refresh: 'HX-Refresh',
  Retarget: 'HX-Retarget',
  Reswap: 'HX-Reswap',
  PushUrl: 'HX-Push-Url',
} as const;

export type HxResponseHeader = (typeof HxResponseHeader)[keyof typeof HxResponseHeader];
