import type { RawQueryParamsData } from 'mobx-location-history';
import type { MatchOptions, ParseOptions } from 'path-to-regexp';
import type { AnyObject, Maybe, MaybePromise } from 'yummies/types';
import type { RouteGlobalConfig } from '../config/index.js';
import type { AnyAbstractRouteEntity } from '../route-group/route-group.types.js';
import type { VirtualRoute } from '../virtual-route/index.js';
import type { Route } from './route.js';

export type NavigationTrx<
  TParams extends AnyObject = AnyObject,
  TQuery extends Record<string, any> = AnyObject,
> = {
  state?: any;
  /** Path params, including inherited ones. */
  params?: TParams;
  url: string;
  replace?: boolean;
  query?: Partial<TQuery>;
  preferSkipHistoryUpdate?: boolean;
};

/** Returning `false` means ignore navigation */
export type BeforeOpenFeedback =
  | void
  | boolean
  | Pick<NavigationTrx, 'url' | 'state' | 'replace'>;

export interface UrlCreateParams<
  TInput,
  TQuery extends Record<string, any> = AnyObject,
> {
  baseUrl?: string | undefined;
  params: TInput;
  query: Partial<TQuery>;
}

export type UrlCreateParamsFn<
  TInput = any,
  TQuery extends Record<string, any> = AnyObject,
> = (
  params: UrlCreateParams<TInput, TQuery>,
  currentQueryData: RawQueryParamsData,
) => Maybe<UrlCreateParams<TInput, TQuery>>;

/** [Options for `createUrl()`](https://js2me.github.io/mobx-route/core/Route.html#createurl) */
export interface CreatedUrlOutputParams {
  /** Merge the current query before applying supplied values. */
  mergeQuery?: boolean;
  /** Omit the search string from the resulting URL. */
  omitQuery?: boolean;
}

export interface RouteConfiguration<
  TPath extends string,
  TInput extends InputPathParams<TPath> = InputPathParams<TPath>,
  TOutput extends AnyObject = ParsedPathParams<TPath>,
  TQuery extends Record<string, any> = AnyObject,
> extends Omit<Partial<RouteGlobalConfig>, 'createUrl'> {
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#abortsignal) */
  abortSignal?: AbortSignal;
  index?: boolean;
  hash?: boolean;
  /**
   * Exact match for the path
   * @default false
   */
  exact?: boolean;
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#meta) */
  meta?: AnyObject;
  parseOptions?: ParseOptions;
  matchOptions?: MatchOptions & ParseOptions;
  parent?: AnyRoute | null;
  children?: AnyRoute[];
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#params) */
  params?: (
    params: ParsedPathParams<TPath>,
    meta: AnyObject | undefined,
  ) => TOutput | null | false;
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#checkopened) */
  checkOpened?: (parsedPathData: ParsedPathData<NoInfer<TPath>>) => boolean;
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#beforeopen) */
  beforeOpen?: (
    navigationTransaction: NavigationTrx<NoInfer<TInput>, NoInfer<TQuery>>,
  ) => MaybePromise<BeforeOpenFeedback>;
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#afterclose) */
  afterClose?: () => void;
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#afteropen) */
  afterOpen?: (
    data: ParsedPathData<NoInfer<TPath>>,
    route: NoInfer<Route<TPath, TInput, TOutput, TQuery>>,
  ) => void;
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#afterupdate) */
  afterUpdate?: NonNullable<
    RouteConfiguration<TPath, TInput, TOutput, TQuery>['afterOpen']
  >;
  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#createurl) */
  createUrl?: UrlCreateParamsFn<TInput, TQuery>;
}

export type AnyRoute = Route<any, any, any, any>;

export type InputPathParam = string | number | boolean | null;

export type ParsedPathParam = string;

type Simplify<T> = T extends infer U ? { [K in keyof U]: U[K] } : never;

export type RouteParams<TRoute extends AnyAbstractRouteEntity> =
  TRoute extends { pathDeclaration: string }
    ? ParsedPathParams<TRoute['pathDeclaration']>
    : TRoute extends { params: infer TParams }
      ? Exclude<TParams, null>
      : AnyObject;

export type PathToObject<
  Path extends string,
  PropertyValue = string,
> = Simplify<
  Path extends `${infer Prefix}{${infer Optional}}${infer Suffix}`
    ? PathToObject<`${Prefix}${Suffix}`, PropertyValue> &
        Partial<PathToObject<Optional, PropertyValue>>
    : Path extends `${infer PartA}/${infer PartB}`
      ? PathToObject<PartA, PropertyValue> & PathToObject<PartB, PropertyValue>
      : Path extends `:${infer Param}?`
        ? { [K in Param]?: PropertyValue }
        : Path extends `:${infer Param}`
          ? { [K in Param]: PropertyValue }
          : Path extends `*${infer Wildcard}`
            ? { [K in Wildcard]: PropertyValue[] }
            : {}
>;

export type ParsedPathParams<Path extends string> = PathToObject<
  Path,
  ParsedPathParam
>;

export type InputPathParams<Path extends string> = PathToObject<
  Path,
  InputPathParam
>;

export interface RouteNavigateParams<
  TQuery extends Record<string, any> = AnyObject,
> {
  replace?: boolean;
  state?: any;
  query?: Partial<TQuery>;
  mergeQuery?: boolean;
}

export interface ParsedPathData<TPath extends string> {
  path: string;
  params: ParsedPathParams<TPath>;
}

export type InferPath<T extends AnyRoute> =
  T extends Route<infer TPath, any, any, any> ? TPath : never;

export type InferInputParams<T extends AnyRoute> =
  T extends VirtualRoute<infer TParams>
    ? TParams
    : T extends Route<any, infer TInput, any, any>
      ? TInput
      : never;

export type InferParams<T extends AnyRoute> =
  T extends VirtualRoute<infer TParams>
    ? TParams
    : T extends Route<any, any, infer TParams, any>
      ? TParams
      : never;

/**
 * Extracts the query params input type from a route.
 *
 * Note: this represents the INPUT shape used in `open()`, `createUrl()`, etc.
 * The actual `route.query.data` values are always `Record<string, string>` at runtime.
 */
export type InferQueryParams<T extends AnyRoute> =
  T extends Route<any, any, any, infer TQuery> ? TQuery : never;
