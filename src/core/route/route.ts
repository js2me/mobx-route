import { createAtom, makeObservable, reaction, runInAction, toJS } from 'mobx';
import {
  buildSearchString,
  createPath,
  type History,
  type IQueryParams,
} from 'mobx-location-history';
import {
  compile,
  match,
  type ParamData,
  parse,
  type TokenData,
} from 'path-to-regexp';
import * as annotation from 'yummies/mobx';
import type { AnyObject, IsPartial, Maybe } from 'yummies/types';
import { routeConfig } from '../config/index.js';
import { RouteLifetime } from '../route-lifetime.js';
import type {
  AnyRoute,
  BeforeOpenFeedback,
  CreatedUrlOutputParams,
  InputPathParams,
  NavigationTrx,
  ParsedPathData,
  ParsedPathParams,
  RouteConfiguration,
  RouteNavigateParams,
  UrlCreateParams,
} from './route.types.js';

declare const process: { env: { NODE_ENV?: string } };

const annotations = {
  isConfigPathMatched: annotation.computed,
  isPathMatched: annotation.computed,
  isOpened: annotation.computed,
  isOpening: annotation.computed,
  path: annotation.computed,
  absolutePath: annotation.computed,
  hasOpenedChildren: annotation.computed,
  baseUrl: annotation.computed,
  parsedPathData: annotation.computedStruct,
  params: annotation.computedStruct,
  children: annotation.observable,
  parent: annotation.observableRef,
  status: annotation.observableRef,
};

// A match may only cover a prefix of the current URL. Compare the inputs
// around beforeOpen instead of comparing a generated URL with that prefix.
function snapshotMatch(trx: NavigationTrx) {
  const params = { ...trx.params };
  for (const key of Object.keys(params)) {
    // Wildcards are arrays and the hook may edit them in place.
    if (Array.isArray(params[key])) params[key] = params[key].slice();
  }
  return {
    url: trx.url,
    state: trx.state,
    replace: trx.replace,
    params,
    search: buildSearchString(trx.query ?? {}),
  };
}

/**
 * Class for creating path based route.
 *
 * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html)
 */
export class Route<
  TPath extends string,
  TInputParams extends InputPathParams<TPath> = InputPathParams<TPath>,
  TOutputParams extends AnyObject = ParsedPathParams<TPath>,
  TQueryParams extends Record<string, any> = AnyObject,
> {
  #pendingMatch?: ReturnType<typeof snapshotMatch>;
  #disposal?: ReturnType<typeof createAtom>;
  private readonly lifetime = new RouteLifetime(() => {
    this.#pendingMatch = undefined;
    if (this.status === 'unknown' && !this.#disposal) return;
    runInAction(() => {
      this.status = 'unknown';
      this.#disposal?.reportChanged();
    });
  });

  protected history: History;

  /**
   * Parent route.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#parent)
   */
  parent: AnyRoute | null;

  query: IQueryParams;

  private _tokenData: TokenData | undefined;
  private _matcher?: ReturnType<typeof match>;
  private _compiler?: ReturnType<typeof compile>;
  private ignoreOpenByPathMatch = false;
  private isUpdate = false;
  protected status:
    | 'opening'
    | 'closed'
    | 'open-rejected'
    | 'open-confirmed'
    | 'unknown';

  meta?: AnyObject;

  /**
   * Route path pattern declaration.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#pathdeclaration)
   */
  pathDeclaration: TPath;

  /**
   * Indicates if this route is an index route. Index routes activate when parent route path matches exactly.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#isindex)
   */
  isIndex: boolean;

  /**
   * Indicates if this route is an hash route.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#ishash)
   */
  isHash: boolean;

  /**
   * Array of child routes.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#children)
   */
  children: AnyRoute[] = [];

  constructor(
    pathDeclaration: TPath,
    protected config: RouteConfiguration<
      TPath,
      TInputParams,
      TOutputParams,
      TQueryParams
    > = {},
  ) {
    this.history = config.history ?? routeConfig.get().history;
    this.query = config.queryParams ?? routeConfig.get().queryParams;
    this.pathDeclaration = pathDeclaration;
    this.isIndex = !!this.config.index;
    this.isHash = !!this.config.hash;
    this.meta = this.config.meta;
    this.status = 'unknown';
    this.parent = config.parent ?? null;

    makeObservable(this, annotations);

    this.lifetime.initialize(
      config.abortSignal,
      () => this.destroy(),
      () => {
        if (this.lifetime.isInactive) return;

        this.lifetime.trackReaction(
          'activation',
          reaction(
            () =>
              this.isConfigPathMatched &&
              (config.beforeOpen ? this.history.location.key : true),
            this.checkPathMatch,
            { fireImmediately: true },
          ),
        );
        if (this.lifetime.isInactive || !config.afterUpdate) return;

        this.lifetime.trackReaction(
          'updates',
          reaction(
            () => {
              if (this.status !== 'open-confirmed') return undefined;
              return [this.parsedPathData, this.query.data] as const;
            },
            (value, prevValue) => {
              if (value && prevValue) this.#notifyOpened('afterUpdate');
            },
            { equals: annotation.comparer.structural },
          ),
        );
      },
    );
  }

  protected get baseUrl() {
    const baseUrl = this.config.baseUrl ?? routeConfig.get().baseUrl;
    return baseUrl?.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  }

  /**
   * Checks whether current route matches provided path.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#matchpath)
   */
  matchPath(path?: Maybe<string>): ParsedPathData<TPath> | null {
    let pathnameToCheck: string;

    if (path != null) {
      pathnameToCheck = path;
    } else if (this.isHash) {
      pathnameToCheck = this.history.location.hash.slice(1);
    } else {
      pathnameToCheck = this.history.location.pathname;
    }

    if (this.baseUrl) {
      if (!pathnameToCheck.startsWith(this.baseUrl)) {
        return null;
      }

      pathnameToCheck = pathnameToCheck.replace(this.baseUrl, '');
    }

    if (
      (this.pathDeclaration === '' || this.pathDeclaration === '/') &&
      (pathnameToCheck === '/' || pathnameToCheck === '')
    ) {
      return { params: {} as any, path: pathnameToCheck };
    }

    if (!this._matcher) {
      const data = this.tokenData;
      const first = data.tokens[0];
      const { matchOptions } = this.config;
      // Only defer compilation for ordinary paths that need no compiler validation.
      if (
        first?.type === 'text' &&
        first.value.length > pathnameToCheck.length &&
        !matchOptions &&
        data.tokens.every((token, i) =>
          i % 2
            ? token.type === 'param'
            : token.type === 'text' && !!token.value,
        )
      ) {
        return null;
      }
      this._matcher = match(data, {
        end: this.config.exact ?? false,
        ...matchOptions,
      });
    }
    const parsed = this._matcher(pathnameToCheck);

    if (parsed === false) {
      return null;
    }

    return parsed as ParsedPathData<TPath>;
  }

  protected get parsedPathData(): ParsedPathData<TPath> | null {
    return this.matchPath();
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#isopening)
   *
   * Also true in the short gap after history already matches this route but
   * `confirmOpening` has not started yet (e.g. browser Back) — otherwise every
   * route looks closed for one tick and RouteViewGroup unmounts the page.
   */
  get isOpening() {
    if (this.lifetime.isInactive) return false;
    if (this.status === 'opening') return this.#observeOpenState(true);
    if (!this.isConfigPathMatched || this.params === null) return false;

    return this.#observeOpenState(
      this.status === 'closed' || this.status === 'unknown',
    );
  }

  /**
   * Matched path segment for current URL.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#path)
   */
  get path(): string | null {
    return this.parsedPathData?.path ?? null;
  }

  /**
   * Matched path segment for current URL with base URL.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#absolutepath)
   */
  get absolutePath(): string | null {
    const path = this.path;

    if (path === null) {
      return null;
    }

    return `${this.baseUrl || ''}${path}`;
  }

  /**
   * Current parsed path parameters.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#params)
   */
  get params(): TOutputParams | null {
    if (!this.parsedPathData?.params) {
      return null;
    }

    if (this.config.params) {
      const result = this.config.params(
        this.parsedPathData.params,
        this.config.meta,
      );
      return result || null;
    }

    return (
      (this.parsedPathData?.params as unknown as Maybe<TOutputParams>) ?? null
    );
  }

  protected get isConfigPathMatched() {
    return this.parsedPathData !== null;
  }

  /**
   * Whether the current URL path includes this route's path pattern.
   * Uses prefix matching (`end: false`), so `/users` matches `/users/123`.
   * Useful for navigation menu highlighting.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#ispathmatched)
   */
  get isPathMatched(): boolean {
    let pathname = this.isHash
      ? this.history.location.hash.slice(1)
      : this.history.location.pathname;

    if (this.baseUrl) {
      if (!pathname.startsWith(this.baseUrl)) return false;
      pathname = pathname.replace(this.baseUrl, '');
    }

    // Root route always matches any path (prefix of everything)
    if (this.pathDeclaration === '' || this.pathDeclaration === '/') {
      return pathname === '/' || pathname === '' || pathname.startsWith('/');
    }

    const matcher = match(this.tokenData, {
      end: false,
      ...this.config.matchOptions,
    });
    return matcher(pathname) !== false;
  }

  /**
   * Defines the "open" state for this route.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#isopened)
   */
  get isOpened() {
    if (
      this.lifetime.isInactive ||
      !this.isConfigPathMatched ||
      this.params === null ||
      this.status !== 'open-confirmed'
    ) {
      return false;
    }

    // this.parsedPathData is defined because this.params !== null
    const opened =
      !this.config.checkOpened || this.config.checkOpened(this.parsedPathData!);
    return this.#observeOpenState(opened);
  }

  #observeOpenState(open: boolean) {
    if (!open || this.lifetime.isInactive) return false;
    // Disposal can change the computed state without changing the route status.
    this.#disposal ??= createAtom('Route disposal');
    this.#disposal.reportObserved();
    return true;
  }

  /**
   * Allows to create child route based on this route with merging this route path and extending path.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#extend)
   */
  extend<
    TExtendedPath extends string,
    TExtendedInputParams extends
      InputPathParams<`${TPath}${TExtendedPath}`> = InputPathParams<`${TPath}${TExtendedPath}`>,
    TExtendedOutputParams extends AnyObject = TInputParams &
      ParsedPathParams<`${TPath}${TExtendedPath}`>,
    TExtendedQueryParams extends Record<string, any> = TQueryParams,
  >(
    pathDeclaration: TExtendedPath,
    config?: Omit<
      RouteConfiguration<
        `${TPath}${TExtendedPath}`,
        TInputParams & TExtendedInputParams,
        TExtendedOutputParams,
        TExtendedQueryParams
      >,
      'parent'
    >,
  ) {
    type ExtendedRoutePath = `${TPath}${TExtendedPath}`;
    const { index, params, exact, ...configFromCurrentRoute } = this.config;

    const extendedChild = new Route<
      ExtendedRoutePath,
      TInputParams & TExtendedInputParams,
      TExtendedOutputParams,
      TExtendedQueryParams
    >(`${this.pathDeclaration}${pathDeclaration}`, {
      ...configFromCurrentRoute,
      ...config,
      parent: this,
    } as any);

    this.addChildren(extendedChild as any);

    return extendedChild;
  }

  /**
   * Manually add child routes.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#addchildren)
   */
  addChildren(...routes: AnyRoute[]) {
    this.children.push(...routes);
  }

  /**
   * Remove specified routes from children.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#removechildren)
   */
  removeChildren(...routes: AnyRoute[]) {
    this.children = this.children.filter((child) => !routes.includes(child));
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#hasopenedchildren)
   */
  get hasOpenedChildren(): boolean {
    return this.children.some(
      (child) => child.isOpened || child.hasOpenedChildren,
    );
  }

  protected processParams(
    params?: TInputParams | null | undefined,
  ): ParamData | undefined {
    if (params == null) return undefined;

    const result: ParamData = {};
    for (const [key, value] of Object.entries(params)) {
      if (value != null) {
        result[key] = Array.isArray(value) ? value.map(String) : String(value);
      }
    }
    return result;
  }

  /**
   * Generates full route URL.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#createurl)
   */
  createUrl(
    ...args: IsPartial<TInputParams> extends true
      ? [
          params?: Maybe<TInputParams>,
          query?: Maybe<Partial<TQueryParams>>,
          mergeQueryOrParams?: boolean | CreatedUrlOutputParams,
        ]
      : [
          params: TInputParams,
          query?: Maybe<Partial<TQueryParams>>,
          mergeQueryOrParams?: boolean | CreatedUrlOutputParams,
        ]
  ) {
    const params = args[0];
    const rawQuery = args[1];
    const mergeQueryOrOutputParams = args[2] ?? this.isAbleToMergeQuery;
    const outputParams: Maybe<CreatedUrlOutputParams> =
      typeof mergeQueryOrOutputParams === 'boolean'
        ? { mergeQuery: mergeQueryOrOutputParams }
        : mergeQueryOrOutputParams;

    const query = outputParams?.mergeQuery
      ? ({ ...this.query.data, ...rawQuery } as Partial<TQueryParams>)
      : ((rawQuery ?? {}) as Partial<TQueryParams>);

    this._compiler ??= compile(this.tokenData);

    const defaultUrlCreateParams: UrlCreateParams<TInputParams, TQueryParams> =
      {
        baseUrl: this.baseUrl,
        params: params as TInputParams,
        query,
      };
    const urlCreateParams: UrlCreateParams<TInputParams, TQueryParams> =
      this.config.createUrl?.(defaultUrlCreateParams, this.query.data) ??
      routeConfig.get().createUrl?.(defaultUrlCreateParams, this.query.data) ??
      defaultUrlCreateParams;

    let path: string;

    try {
      path = this._compiler(this.processParams(urlCreateParams.params));
    } catch (e) {
      if (process.env.NODE_ENV !== 'production') {
        console.error(
          'Error #1: Route path compilation failed\n' +
            'The path pattern could not be built into a URL (often missing or invalid params for a `:param` segment). Using fallbackPath or "/".\n' +
            'See docs: https://js2me.github.io/mobx-route/errors/1',
          e,
        );
      } else {
        console.error('minified error #1;see mobx-route docs', e);
      }
      path = this.config.fallbackPath ?? routeConfig.get().fallbackPath ?? '/';
    }

    const url = `${urlCreateParams.baseUrl || ''}${this.isHash ? '#' : ''}${path}`;

    if (outputParams?.omitQuery) {
      return url;
    }

    return `${url}${buildSearchString(urlCreateParams.query)}`;
  }

  /**
   * Navigates to this route.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#open)
   */
  open(
    ...args: IsPartial<TInputParams> extends true
      ? [
          params?: TInputParams | null | undefined,
          navigateParams?: RouteNavigateParams<TQueryParams>,
        ]
      : [
          params: TInputParams,
          navigateParams?: RouteNavigateParams<TQueryParams>,
        ]
  ): Promise<void>;
  open(
    ...args: IsPartial<TInputParams> extends true
      ? [
          params?: TInputParams | null | undefined,
          replace?: RouteNavigateParams<TQueryParams>['replace'],
          query?: RouteNavigateParams<TQueryParams>['query'],
        ]
      : [
          params: TInputParams,
          replace?: RouteNavigateParams<TQueryParams>['replace'],
          query?: RouteNavigateParams<TQueryParams>['query'],
        ]
  ): Promise<void>;
  open(
    url: string,
    navigateParams?: RouteNavigateParams<TQueryParams>,
  ): Promise<void>;
  open(
    url: string,
    replace?: RouteNavigateParams<TQueryParams>['replace'],
    query?: RouteNavigateParams<TQueryParams>['query'],
  ): Promise<void>;

  async open(...args: any[]) {
    if (this.lifetime.isInactive) return;

    const {
      replace,
      state: rawState,
      query: rawQuery,
      mergeQuery: rawMergeQuery,
    } = typeof args[1] === 'boolean' || args.length > 2
      ? ({
          replace: args[1],
          query: args[2],
        } as RouteNavigateParams<TQueryParams>)
      : ((args[1] ?? {}) as RouteNavigateParams<TQueryParams>);

    const mergeQuery = rawMergeQuery ?? this.isAbleToMergeQuery;
    const query = (
      mergeQuery ? { ...this.query.data, ...rawQuery } : rawQuery
    ) as Partial<TQueryParams> | undefined;

    const params = typeof args[0] === 'string' ? undefined : args[0];
    const url =
      typeof args[0] === 'string'
        ? args[0]
        : this.createUrl(args[0], query, false);

    const trx: NavigationTrx<TInputParams, TQueryParams> = {
      url,
      params: params as TInputParams,
      replace,
      state: rawState ?? null,
      query,
    };
    if (this.lifetime.isInactive) return;

    this.isUpdate = this.status === 'open-confirmed';
    this.ignoreOpenByPathMatch = true;
    const isConfirmed = await this.confirmOpening(trx);

    if (isConfirmed !== true) {
      this.ignoreOpenByPathMatch = false;
      this.isUpdate = false;
    }
  }

  /**
   * Updates the current route if it is already open.
   * Unlike `open`, this is a no-op if the route is not open,
   * defaults to `replace: true` instead of push,
   * and defaults to `mergeQuery: true` when no query params are provided.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#update)
   */
  update(
    params?: TInputParams | null | undefined,
    navigateParams?: RouteNavigateParams<TQueryParams>,
  ): Promise<void>;
  update(
    params?: TInputParams | null | undefined,
    replace?: RouteNavigateParams<TQueryParams>['replace'],
    query?: RouteNavigateParams<TQueryParams>['query'],
  ): Promise<void>;
  update(
    url: string,
    navigateParams?: RouteNavigateParams<TQueryParams>,
  ): Promise<void>;
  update(
    url: string,
    replace?: RouteNavigateParams<TQueryParams>['replace'],
    query?: RouteNavigateParams<TQueryParams>['query'],
  ): Promise<void>;

  async update(...args: any[]) {
    if (this.lifetime.isInactive || this.status !== 'open-confirmed') {
      return;
    }

    // Reuse current path params when omitted
    if (args[0] == null) {
      args[0] = this.parsedPathData?.params;
    }

    const secondArg = args[1];
    const isObjectParams = typeof secondArg === 'object' && secondArg !== null;

    if (isObjectParams) {
      args[1] = {
        replace: true,
        ...('query' in secondArg ? {} : { mergeQuery: true }),
        ...secondArg,
      };
    } else if (typeof secondArg === 'boolean') {
      if (args[2] === undefined) {
        args[1] = { replace: secondArg, mergeQuery: true };
        args.length = 2;
      }
    } else if (args.length === 1) {
      args[1] = { replace: true, mergeQuery: true };
    }

    return (this.open as (...args: any[]) => Promise<void>)(...args);
  }

  protected get tokenData() {
    if (!this._tokenData) {
      this._tokenData = parse(this.pathDeclaration, this.config.parseOptions);
    }
    return this._tokenData;
  }

  // An undefined result keeps the entry that triggered the match.
  #resolveBeforeOpen(
    trx: NavigationTrx<TInputParams, TQueryParams>,
    feedback: BeforeOpenFeedback,
    match?: ReturnType<typeof snapshotMatch>,
  ): string | undefined {
    if (typeof feedback === 'object' && feedback !== trx) {
      Object.assign(trx, feedback);
      return trx.url;
    }

    if (match) {
      if (feedback === trx && trx.url !== match.url) return trx.url;
      if (
        annotation.comparer.structural(match.params, trx.params) &&
        match.search === buildSearchString(trx.query ?? {})
      ) {
        // A state-only update must keep the whole URL, including child paths.
        if (
          feedback === trx &&
          (trx.replace !== match.replace ||
            !annotation.comparer.structural(trx.state, match.state))
        )
          return createPath(this.history.location);
        return;
      }
    }

    const url = this.createUrl(trx.params as TInputParams, trx.query, false);
    if (!match || feedback === trx || url !== trx.url) return url;
  }

  protected async confirmOpening(
    trx: NavigationTrx<TInputParams, TQueryParams>,
  ) {
    if (!this.isUpdate && this.status !== 'opening') {
      this.#setStatus('opening');
    }
    if (this.lifetime.isInactive) return;

    let skipHistoryUpdate = !!trx.preferSkipHistoryUpdate;

    if (skipHistoryUpdate) {
      this.ignoreOpenByPathMatch = false;
    }

    if (this.config.beforeOpen) {
      const match = skipHistoryUpdate ? snapshotMatch(trx) : undefined;
      this.#pendingMatch = match;
      // Keep edits to observable state local to the guard until it commits.
      if (match) trx.state = toJS(trx.state);
      const feedback = await this.config.beforeOpen(trx);
      if (this.lifetime.isInactive || this.#pendingMatch !== match) return;
      this.#pendingMatch = undefined;

      if (feedback === false) {
        this.#setStatus('open-rejected');
        return;
      }

      const url = this.#resolveBeforeOpen(trx, feedback, match);
      skipHistoryUpdate = url === undefined;
      if (url !== undefined) trx.url = url;
    }

    if (this.lifetime.isInactive) return;

    if (!skipHistoryUpdate) {
      if (trx.replace) {
        this.history.replace(trx.url, trx.state);
      } else {
        this.history.push(trx.url, trx.state);
      }
    }

    if (this.lifetime.isInactive) return;
    if (this.isConfigPathMatched) {
      const wasAlreadyConfirmed = this.status === 'open-confirmed';
      if (!this.#setStatus('open-confirmed')) return;

      if (this.isUpdate) {
        this.isUpdate = false; // The update reaction calls afterUpdate.
      } else if (!wasAlreadyConfirmed) {
        this.#notifyOpened('afterOpen');
      }
    }

    return true;
  }

  protected confirmClosing() {
    return this.#setStatus('closed');
  }

  #setStatus(status: Route<TPath>['status']) {
    if (this.lifetime.isInactive) return false;
    runInAction(() => {
      this.status = status;
    });
    // Observable writes can synchronously call code that destroys the route.
    return !this.lifetime.isInactive;
  }

  #notifyOpened(hook: 'afterOpen' | 'afterUpdate') {
    if (this.lifetime.isInactive) return;
    const callback = this.config[hook];
    if (!callback) return;
    const pathData = this.parsedPathData;
    if (pathData && !this.lifetime.isInactive) {
      callback.call(this.config, pathData, this);
    }
  }

  private checkPathMatch = async (
    entry: boolean | string,
    previous?: boolean | string,
  ) => {
    if (this.lifetime.isInactive) return;
    const isPathMatched = entry !== false;
    // A new entry for the same route supersedes its pending guard.
    // Once open, ordinary updates still go through afterUpdate.
    if (
      isPathMatched &&
      previous !== undefined &&
      previous !== false &&
      !this.#pendingMatch &&
      this.status !== 'open-rejected'
    )
      return;
    this.#pendingMatch = undefined;

    // A route that starts closed has nothing to close.
    if (!isPathMatched && previous === undefined) return;

    if (isPathMatched) {
      // after manual open call
      if (this.ignoreOpenByPathMatch) {
        this.ignoreOpenByPathMatch = false;
        if (
          this.status === 'opening' &&
          this.parsedPathData &&
          this.#setStatus('open-confirmed')
        ) {
          const hook = this.isUpdate ? 'afterUpdate' : 'afterOpen';
          this.isUpdate = false;
          this.#notifyOpened(hook);
        }
        // update() delegates to confirmOpening
        return;
      }

      // already confirmed
      if (this.status === 'open-confirmed') {
        return;
      }

      // Set opening sync to avoid isOpened/isOpening flicker.
      if (this.status !== 'opening' && !this.#setStatus('opening')) return;

      const pathData = this.parsedPathData;
      if (!pathData) return;
      const query = this.query.data;
      const trx: NavigationTrx<TInputParams, TQueryParams> = {
        url: `${pathData.path}${buildSearchString(query)}`,
        params: pathData.params as TInputParams,
        state: this.history.location.state,
        query: query as Partial<TQueryParams>,
        preferSkipHistoryUpdate: true,
      };

      await this.confirmOpening(trx);
    } else {
      this.ignoreOpenByPathMatch = false;

      const isConfirmed = this.confirmClosing();

      if (isConfirmed && !this.lifetime.isInactive) {
        this.config.afterClose?.();
      }
    }
  };

  private get isAbleToMergeQuery() {
    return this.config.mergeQuery ?? routeConfig.get().mergeQuery;
  }

  /**
   * Destroys route subscriptions and reactions.
   *
   * [**Documentation**](https://js2me.github.io/mobx-route/core/Route.html#destroy)
   */
  destroy() {
    this.lifetime.dispose();
  }
}

export const createRoute = <
  TPath extends string,
  TInputParams extends InputPathParams<TPath> = InputPathParams<TPath>,
  TOutputParams extends AnyObject = ParsedPathParams<TPath>,
  TQueryParams extends Record<string, any> = AnyObject,
>(
  path: TPath,
  config?: RouteConfiguration<TPath, TInputParams, TOutputParams, TQueryParams>,
) => new Route<TPath, TInputParams, TOutputParams, TQueryParams>(path, config);
