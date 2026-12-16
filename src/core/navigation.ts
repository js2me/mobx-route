import type { History, IQueryParams } from 'mobx-location-history';
import type { IsPartial, Maybe } from 'yummies/types';
import type { RouteNavigateParams } from './route/route.types.js';

export type WithParams<P, Args extends unknown[]> =
  IsPartial<P> extends true
    ? [params?: Maybe<P>, ...Args]
    : [params: P, ...Args];

export function resolveQuery<Q extends Record<string, any>>(
  source: IQueryParams,
  query: Partial<Q> | undefined,
  merge?: boolean,
): Partial<Q> | undefined {
  return merge ? ({ ...source.data, ...query } as Partial<Q>) : query;
}

export function writeHistory(
  history: History,
  url: string,
  options?: RouteNavigateParams,
) {
  history[options?.replace ? 'replace' : 'push'](url, options?.state);
}
