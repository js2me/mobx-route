import { createAtom, makeObservable, toJS } from 'mobx';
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
import type { AnyObject, Maybe } from 'yummies/types';
import { routeConfig } from '../config/index.js';
import { resolveQuery, type WithParams, writeHistory } from '../navigation.js';
import { RouteLifetime, type RouteStatus } from '../route-lifetime.js';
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
} from './route.types.js';

declare const process: { env: { NODE_ENV?: string } };

type Status = RouteStatus | 'open-confirmed';
type MatchSnapshot = ReturnType<typeof snapshotMatch>;
type NavigationOptions<Q extends AnyObject> = [
  navigateParams?: RouteNavigateParams<Q>,
];
type PositionalOptions<Q> = [replace?: boolean, query?: Partial<Q>];
type UrlOptions<Q> = [
  query?: Maybe<Partial<Q>>,
  mergeQueryOrParams?: boolean | CreatedUrlOutputParams,
];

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

/** [Path-based route](https://js2me.github.io/mobx-route/core/Route.html) */
export class Route<
  TPath extends string,
  TInput extends InputPathParams<TPath> = InputPathParams<TPath>,
  TOutput extends AnyObject = ParsedPathParams<TPath>,
  TQuery extends Record<string, any> = AnyObject,
> {
  // A subclass can decline a manual open while a history guard is still pending.
  #pendingMatch?: MatchSnapshot;
  #manualOpen = false;
  #disposal?: ReturnType<typeof createAtom>;
  private readonly lifetime = new RouteLifetime((status: Status) => {
    if (status === 'unknown') {
      this.#pendingMatch = undefined;
      if (this.status === 'unknown' && !this.#disposal) return;
    }
    this.status = status;
    if (status === 'unknown') this.#disposal?.reportChanged();
  });

  protected history: History;

  /** [Parent route](https://js2me.github.io/mobx-route/core/Route.html#parent) */
  parent: AnyRoute | null;

  query: IQueryParams;

  private _tokenData: TokenData | undefined;
  private _matcher?: ReturnType<typeof match>;
  private _compiler?: ReturnType<typeof compile>;
  private isUpdate = false;
  protected status: Status = 'unknown';

  meta?: AnyObject;

  /** [Index route for an exact parent path match](https://js2me.github.io/mobx-route/core/Route.html#isindex) */
  isIndex: boolean;

  /** [Uses the URL hash for routing](https://js2me.github.io/mobx-route/core/Route.html#ishash) */
  isHash: boolean;

  /** [Child routes](https://js2me.github.io/mobx-route/core/Route.html#children) */
  children: AnyRoute[] = [];

  constructor(
    /** [Route path pattern](https://js2me.github.io/mobx-route/core/Route.html#pathdeclaration) */
    public pathDeclaration: TPath,
    protected config: RouteConfiguration<TPath, TInput, TOutput, TQuery> = {},
  ) {
    this.history = config.history ?? routeConfig.get().history;
    this.query = config.queryParams ?? routeConfig.get().queryParams;
    this.isIndex = !!this.config.index;
    this.isHash = !!this.config.hash;
    this.meta = this.config.meta;
    this.parent = config.parent ?? null;

    makeObservable(this, annotations);

    this.lifetime.initialize(config.abortSignal, this, () => {
      this.lifetime.activate(
        () =>
          this.isConfigPathMatched &&
          (config.beforeOpen ? this.history.location.key : true),
        this.checkPathMatch,
      );
      if (config.afterUpdate) {
        this.lifetime.watchUpdates(
          () =>
            this.status === 'open-confirmed'
              ? [this.parsedPathData, this.query.data]
              : undefined,
          () => this.#notifyOpened('afterUpdate'),
        );
      }
    });
  }

  protected get baseUrl() {
    const baseUrl = this.config.baseUrl ?? routeConfig.get().baseUrl;
    return baseUrl?.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  }

  #pathname(path?: Maybe<string>) {
    const value =
      path ??
      (this.isHash
        ? this.history.location.hash.slice(1)
        : this.history.location.pathname);
    const base = this.baseUrl;
    if (!base) return value;
    return value.startsWith(base) ? value.slice(base.length) : null;
  }

  get #isRoot() {
    return this.pathDeclaration === '' || this.pathDeclaration === '/';
  }

  /** [Match an explicit path or the current location](https://js2me.github.io/mobx-route/core/Route.html#matchpath) */
  matchPath(path?: Maybe<string>): ParsedPathData<TPath> | null {
    const pathname = this.#pathname(path);
    if (pathname === null) return null;
    if (this.#isRoot && (pathname === '/' || pathname === '')) {
      return { params: {} as ParsedPathParams<TPath>, path: pathname };
    }

    if (!this._matcher) {
      const data = this.tokenData;
      const first = data.tokens[0];
      const { matchOptions } = this.config;
      // Only defer compilation for ordinary paths that need no compiler validation.
      if (
        first?.type === 'text' &&
        first.value.length > pathname.length &&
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
    return (this._matcher(pathname) || null) as ParsedPathData<TPath> | null;
  }

  protected get parsedPathData(): ParsedPathData<TPath> | null {
    return this.matchPath();
  }

  /**
   * [Opening state](https://js2me.github.io/mobx-route/core/Route.html#isopening)
   * includes the gap before confirmation on Back, keeping RouteViewGroup mounted.
   */
  get isOpening() {
    if (this.lifetime.isInactive) return false;
    if (this.status === 'opening') return this.#observeOpenState(true);
    return this.#observeOpenState(
      this.#validMatch &&
        (this.status === 'closed' || this.status === 'unknown'),
    );
  }

  /** [Matched segment of the current URL](https://js2me.github.io/mobx-route/core/Route.html#path) */
  get path(): string | null {
    return this.parsedPathData?.path ?? null;
  }

  /** [Matched segment including the base URL](https://js2me.github.io/mobx-route/core/Route.html#absolutepath) */
  get absolutePath(): string | null {
    const path = this.path;
    return path === null ? null : (this.baseUrl || '') + path;
  }

  /** [Current parsed path parameters](https://js2me.github.io/mobx-route/core/Route.html#params) */
  get params(): TOutput | null {
    const params = this.parsedPathData?.params;
    if (!params) return null;
    return this.config.params
      ? this.config.params(params, this.config.meta) || null
      : (params as unknown as TOutput);
  }

  protected get isConfigPathMatched() {
    return this.parsedPathData !== null;
  }

  /**
   * [Prefix match](https://js2me.github.io/mobx-route/core/Route.html#ispathmatched)
   * for navigation highlighting. `/users` matches `/users/123` even with `exact`.
   */
  get isPathMatched(): boolean {
    const pathname = this.#pathname();
    if (pathname === null) return false;
    if (this.#isRoot) return pathname === '' || pathname.startsWith('/');

    return (
      match(this.tokenData, { end: false, ...this.config.matchOptions })(
        pathname,
      ) !== false
    );
  }

  /** [Whether this route is open](https://js2me.github.io/mobx-route/core/Route.html#isopened) */
  get isOpened() {
    if (
      this.lifetime.isInactive ||
      !this.#validMatch ||
      this.status !== 'open-confirmed'
    )
      return false;
    return this.#observeOpenState(
      !this.config.checkOpened || this.config.checkOpened(this.parsedPathData!),
    );
  }

  get #validMatch() {
    return this.isConfigPathMatched && this.params !== null;
  }

  #observeOpenState(open: boolean) {
    if (!open || this.lifetime.isInactive) return false;
    // Disposal can change the computed state without changing the route status.
    this.#disposal ??= createAtom('Route disposal');
    this.#disposal.reportObserved();
    return true;
  }

  /** [Create a child by appending to this route’s path](https://js2me.github.io/mobx-route/core/Route.html#extend) */
  extend<
    TChild extends string,
    TChildInput extends
      InputPathParams<`${TPath}${TChild}`> = InputPathParams<`${TPath}${TChild}`>,
    TChildOutput extends AnyObject = TInput &
      ParsedPathParams<`${TPath}${TChild}`>,
    TChildQuery extends Record<string, any> = TQuery,
  >(
    pathDeclaration: TChild,
    config?: Omit<
      RouteConfiguration<
        `${TPath}${TChild}`,
        TInput & TChildInput,
        TChildOutput,
        TChildQuery
      >,
      'parent'
    >,
  ) {
    const { index, params, exact, ...inherited } = this.config;
    const child = new Route<
      `${TPath}${TChild}`,
      TInput & TChildInput,
      TChildOutput,
      TChildQuery
    >(`${this.pathDeclaration}${pathDeclaration}`, {
      ...inherited,
      ...config,
      parent: this,
    } as any);

    this.addChildren(child);
    return child;
  }

  /** [Add child routes](https://js2me.github.io/mobx-route/core/Route.html#addchildren) */
  addChildren(...routes: AnyRoute[]) {
    this.children.push(...routes);
  }

  /** [Remove child routes](https://js2me.github.io/mobx-route/core/Route.html#removechildren) */
  removeChildren(...routes: AnyRoute[]) {
    this.children = this.children.filter((child) => !routes.includes(child));
  }

  /** [Documentation](https://js2me.github.io/mobx-route/core/Route.html#hasopenedchildren) */
  get hasOpenedChildren(): boolean {
    return this.children.some(
      (child) => child.isOpened || child.hasOpenedChildren,
    );
  }

  protected processParams(params?: Maybe<TInput>): ParamData | undefined {
    if (params == null) return undefined;

    const result: ParamData = {};
    for (const [key, value] of Object.entries(params)) {
      if (value == null) continue;
      result[key] = Array.isArray(value) ? value.map(String) : String(value);
    }
    return result;
  }

  /** [Build the full route URL](https://js2me.github.io/mobx-route/core/Route.html#createurl) */
  createUrl(
    ...[params, rawQuery, options]: WithParams<TInput, UrlOptions<TQuery>>
  ) {
    const output = options ?? this.isAbleToMergeQuery;
    const mergeQuery =
      typeof output === 'boolean' ? output : output?.mergeQuery;
    const query =
      resolveQuery(this.query, rawQuery ?? undefined, mergeQuery) ?? {};
    this._compiler ??= compile(this.tokenData);
    const defaults = {
      baseUrl: this.baseUrl,
      params: params as TInput,
      query,
    };
    const input =
      this.config.createUrl?.(defaults, this.query.data) ??
      routeConfig.get().createUrl?.(defaults, this.query.data) ??
      defaults;

    let path: string;
    try {
      path = this._compiler(this.processParams(input.params));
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

    const url = `${input.baseUrl || ''}${this.isHash ? '#' : ''}${path}`;
    return typeof output === 'object' && output?.omitQuery
      ? url
      : url + buildSearchString(input.query);
  }

  /** [Navigate to this route](https://js2me.github.io/mobx-route/core/Route.html#open) */
  open(...args: WithParams<TInput, NavigationOptions<TQuery>>): Promise<void>;
  open(...args: WithParams<TInput, PositionalOptions<TQuery>>): Promise<void>;
  open(url: string, ...options: NavigationOptions<TQuery>): Promise<void>;
  open(url: string, ...options: PositionalOptions<TQuery>): Promise<void>;
  async open(...args: any[]) {
    if (this.lifetime.isInactive) return;

    const [target, option, legacyQuery] = args;
    const navigation: RouteNavigateParams<TQuery> =
      typeof option === 'boolean' || args.length > 2
        ? { replace: option, query: legacyQuery }
        : (option ?? {});
    const { replace, state, query: rawQuery, mergeQuery } = navigation;
    const query = resolveQuery(
      this.query,
      rawQuery,
      mergeQuery ?? this.isAbleToMergeQuery,
    );
    const byUrl = typeof target === 'string';
    const trx: NavigationTrx<TInput, TQuery> = {
      url: byUrl ? target : this.createUrl(target, query, false),
      params: byUrl ? undefined : target,
      replace,
      state: state ?? null,
      query,
    };
    if (this.lifetime.isInactive) return;

    this.isUpdate = this.status === 'open-confirmed';
    this.#manualOpen = true;
    if ((await this.confirmOpening(trx)) !== true) {
      this.#manualOpen = false;
      this.isUpdate = false;
    }
  }

  /**
   * [Update an open route](https://js2me.github.io/mobx-route/core/Route.html#update).
   * Replaces the current entry by default and preserves the query when omitted.
   */
  update(
    params?: Maybe<TInput>,
    ...options: NavigationOptions<TQuery>
  ): Promise<void>;
  update(
    params?: Maybe<TInput>,
    ...options: PositionalOptions<TQuery>
  ): Promise<void>;
  update(url: string, ...options: NavigationOptions<TQuery>): Promise<void>;
  update(url: string, ...options: PositionalOptions<TQuery>): Promise<void>;
  async update(...[params, ...options]: any[]) {
    if (this.lifetime.isInactive || this.status !== 'open-confirmed') return;

    const target = params ?? this.parsedPathData?.params;
    const [option, query] = options;
    if (option && typeof option === 'object') {
      return this.open(target, {
        replace: true,
        ...('query' in option ? {} : { mergeQuery: true }),
        ...option,
      });
    }
    if (
      !options.length ||
      (typeof option === 'boolean' && query === undefined)
    ) {
      return this.open(target, { replace: option ?? true, mergeQuery: true });
    }
    return this.open(target, ...options);
  }

  protected get tokenData() {
    this._tokenData ??= parse(this.pathDeclaration, this.config.parseOptions);
    return this._tokenData;
  }

  // An undefined result keeps the entry that triggered the match.
  #resolveBeforeOpen(
    trx: NavigationTrx<TInput, TQuery>,
    feedback: BeforeOpenFeedback,
    match?: MatchSnapshot,
  ): string | undefined {
    const returned = feedback === trx;
    if (typeof feedback === 'object' && !returned) {
      return Object.assign(trx, feedback).url;
    }

    if (match) {
      if (returned && trx.url !== match.url) return trx.url;
      if (
        annotation.comparer.structural(match.params, trx.params) &&
        match.search === buildSearchString(trx.query ?? {})
      ) {
        // A state-only update must keep the whole URL, including child paths.
        if (
          returned &&
          (trx.replace !== match.replace ||
            !annotation.comparer.structural(trx.state, match.state))
        )
          return createPath(this.history.location);
        return;
      }
    }

    const url = this.createUrl(trx.params as TInput, trx.query, false);
    if (!match || returned || url !== trx.url) return url;
  }

  protected async confirmOpening(trx: NavigationTrx<TInput, TQuery>) {
    if (this.lifetime.isInactive || (!this.isUpdate && !this.#startOpening()))
      return;

    const matched = trx.preferSkipHistoryUpdate;
    if (matched) this.#manualOpen = false;
    let url = matched ? undefined : trx.url;
    if (this.config.beforeOpen) {
      const match = matched ? snapshotMatch(trx) : undefined;
      this.#pendingMatch = match;
      // Keep edits to observable state local to the guard until it commits.
      if (match) trx.state = toJS(trx.state);
      const feedback = await this.config.beforeOpen(trx);
      if (this.lifetime.isInactive || this.#pendingMatch !== match) return;
      this.#pendingMatch = undefined;

      if (feedback === false) {
        this.lifetime.transition('open-rejected');
        return;
      }

      url = this.#resolveBeforeOpen(trx, feedback, match);
      if (url !== undefined) trx.url = url;
      if (this.lifetime.isInactive) return;
    }

    if (url !== undefined) {
      writeHistory(this.history, url, trx);
      if (this.lifetime.isInactive) return;
    }
    return this.isConfigPathMatched ? this.#finishOpening() : true;
  }

  #startOpening() {
    return this.status === 'opening' || this.lifetime.transition('opening');
  }

  #finishOpening(onUpdate?: 'afterUpdate') {
    const alreadyOpen = this.status === 'open-confirmed';
    if (!this.lifetime.transition('open-confirmed')) return;

    // Only a manual match during 'opening' needs an explicit update hook.
    // Ordinary changes to an open route are reported by the update reaction.
    const hook = this.isUpdate ? onUpdate : 'afterOpen';
    this.isUpdate = false;
    if (!alreadyOpen && hook) this.#notifyOpened(hook);
    return true as const;
  }

  protected confirmClosing() {
    return this.lifetime.transition('closed');
  }

  #notifyOpened(hook: 'afterOpen' | 'afterUpdate') {
    if (this.lifetime.isInactive) return;
    const callback = this.config[hook];
    if (!callback) return;
    const data = this.parsedPathData;
    if (data && !this.lifetime.isInactive)
      callback.call(this.config, data, this);
  }

  private checkPathMatch = async (
    entry: boolean | string,
    previous?: boolean | string,
  ) => {
    if (this.lifetime.isInactive) return;
    // Recheck the same route only for a pending or rejected guard.
    if (
      entry !== false &&
      previous !== undefined &&
      previous !== false &&
      !this.#pendingMatch &&
      this.status !== 'open-rejected'
    )
      return;

    this.#pendingMatch = undefined;
    if (entry === false) {
      if (previous === undefined) return;
      this.#manualOpen = false;
      if (this.confirmClosing() && !this.lifetime.isInactive)
        this.config.afterClose?.();
      return;
    }

    if (this.#manualOpen) {
      this.#manualOpen = false;
      if (this.status === 'opening' && this.parsedPathData)
        this.#finishOpening('afterUpdate');
      return;
    }

    if (this.status === 'open-confirmed' || !this.#startOpening()) return;
    const pathData = this.parsedPathData;
    if (!pathData) return;
    const query = this.query.data;
    await this.confirmOpening({
      url: pathData.path + buildSearchString(query),
      params: pathData.params as TInput,
      state: this.history.location.state,
      query: query as Partial<TQuery>,
      preferSkipHistoryUpdate: true,
    });
  };

  private get isAbleToMergeQuery() {
    return this.config.mergeQuery ?? routeConfig.get().mergeQuery;
  }

  /** [Dispose route subscriptions and reactions](https://js2me.github.io/mobx-route/core/Route.html#destroy) */
  destroy() {
    this.lifetime.dispose();
  }
}

export const createRoute = <
  TPath extends string,
  TInput extends InputPathParams<TPath> = InputPathParams<TPath>,
  TOutput extends AnyObject = ParsedPathParams<TPath>,
  TQuery extends Record<string, any> = AnyObject,
>(
  path: TPath,
  config?: RouteConfiguration<TPath, TInput, TOutput, TQuery>,
) => new Route<TPath, TInput, TOutput, TQuery>(path, config);
