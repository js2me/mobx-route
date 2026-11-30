import { action, reaction, runInAction } from 'mobx';
import type { IQueryParams } from 'mobx-location-history';
import { callFunction } from 'yummies/common';
import * as annotation from 'yummies/mobx';
import { applyObservable, type ObservableAnnotationsArray } from 'yummies/mobx';
import type { AnyObject, EmptyObject, IsPartial, Maybe } from 'yummies/types';
import { routeConfig } from '../config/index.js';
import { RouteLifetime } from '../route-lifetime.js';
import type {
  AbstractVirtualRoute,
  VirtualOpenExtraParams,
  VirtualRouteConfiguration,
  VirtualRouteTrx,
} from './virtual-route.types.js';

const annotations: ObservableAnnotationsArray<VirtualRoute<any>> = [
  [annotation.observable, 'params'],
  [annotation.observableRef, 'status', 'openChecker', 'isOuterOpened'],
  [annotation.computed, 'isOpened', 'isOpening', 'isClosing'],
  [action, 'setOpenChecker', 'open', 'close', 'destroy'],
];
const openingHooks = ['beforeOpen', 'open'] as const;

/**
 * Class for creating routes with custom activation logic
 *
 * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html)
 */
export class VirtualRoute<
  TParams extends AnyObject | EmptyObject = EmptyObject,
  TQueryParams extends Record<string, any> = AnyObject,
> implements AbstractVirtualRoute<TParams, TQueryParams>
{
  private readonly lifetime = new RouteLifetime(() => {
    runInAction(() => {
      this.status = 'unknown';
    });
  });

  query: IQueryParams;
  params: TParams | null = null;

  protected status:
    | 'opening'
    | 'open-rejected'
    | 'opened'
    | 'closing'
    | 'closed'
    | 'unknown' = 'unknown';

  private openChecker: Maybe<VirtualRouteConfiguration<TParams>['checkOpened']>;
  // Undefined until the initial route state is observable.
  private observingChecker?: boolean;

  private skipAutoOpenClose = false;

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isouteropened)
   */
  isOuterOpened: boolean | undefined;

  constructor(protected config: VirtualRouteConfiguration<TParams> = {}) {
    this.query = config.queryParams ?? routeConfig.get().queryParams;
    this.lifetime.initialize(
      config.abortSignal,
      () => this.destroy(),
      () => {
        const hadChecker = this.readInitialState();
        applyObservable(this, annotations);
        if (this.lifetime.isInactive) return;

        this.observingChecker = false;
        if (hadChecker) this.observeOpenChecker();
        if (this.lifetime.isInactive) return;

        this.lifetime.trackReaction(
          'updates',
          reaction(
            () => (this.status === 'opened' ? this.query.data : undefined),
            (value, prevValue) => {
              if (value !== undefined && prevValue !== undefined) {
                this.notifyOpened(true);
              }
            },
            { equals: annotation.comparer.structural },
          ),
        );
        if (this.status === 'opened') this.notifyOpened(false);
      },
    );
  }

  private readInitialState() {
    if (this.lifetime.isInactive) return;
    const params = callFunction(this.config.initialParams, this) ?? null;
    if (this.lifetime.isInactive) return;
    this.params = params;

    const checker = this.config.checkOpened;
    this.openChecker = checker;
    const isOpened = this.openChecker?.(this);
    if (this.lifetime.isInactive) return;
    this.isOuterOpened = isOpened;
    this.status = isOpened ? 'opened' : 'unknown';
    return !!checker;
  }

  private observeOpenChecker() {
    if (this.observingChecker !== false || this.lifetime.isInactive) return;
    this.observingChecker = true;
    this.lifetime.trackReaction(
      'activation',
      reaction(
        () => (this.lifetime.isInactive ? undefined : this.openChecker?.(this)),
        (isOpened) => this.onOuterOpenChanged(isOpened),
        { fireImmediately: true },
      ),
    );
  }

  private onOuterOpenChanged(isOpened: boolean | undefined) {
    if (this.lifetime.isInactive) return;
    this.isOuterOpened = isOpened;
    if (
      this.lifetime.isInactive ||
      this.skipAutoOpenClose ||
      this.status === 'closing' ||
      this.status === 'opening'
    ) {
      return;
    }

    if (isOpened && this.status !== 'opened') {
      void this.confirmOpening({
        params: this.params,
        ...this.config.getAutoOpenParams?.(this),
      });
    } else if (
      !isOpened &&
      this.status !== 'closed' &&
      this.status !== 'unknown'
    ) {
      void this.confirmClosing('automatic');
    }
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isopened)
   */
  get isOpened() {
    return (
      this.status === 'opened' &&
      this.isOuterOpened !== false &&
      !this.lifetime.isInactive
    );
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isopening)
   */
  get isOpening() {
    return this.status === 'opening' && !this.lifetime.isInactive;
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isclosing)
   */
  get isClosing() {
    return this.status === 'closing' && !this.lifetime.isInactive;
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#setopenchecker)
   */
  setOpenChecker(
    openChecker: Maybe<VirtualRouteConfiguration<TParams>['checkOpened']>,
  ) {
    this.openChecker = openChecker;
    if (openChecker) this.observeOpenChecker();
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#open)
   */
  open(
    ...args: IsPartial<TParams> extends true
      ? [
          params?: Maybe<TParams>,
          extraParams?: VirtualOpenExtraParams<TQueryParams>,
        ]
      : [params: TParams, extraParams?: VirtualOpenExtraParams<TQueryParams>]
  ): Promise<void>;
  async open(...args: any[]) {
    return this.runManualTransition(() =>
      this.confirmOpening({ params: args[0] ?? null, extra: args[1] }),
    );
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#close)
   */
  async close() {
    return this.runManualTransition(() => this.confirmClosing('manual'));
  }

  private async runManualTransition<T>(run: () => Promise<T>) {
    if (this.lifetime.isInactive) return;
    this.skipAutoOpenClose = true;
    try {
      return await run();
    } finally {
      this.skipAutoOpenClose = false;
    }
  }

  private async confirmOpening({ params, extra }: VirtualRouteTrx) {
    const isUpdate = this.status === 'opened';
    if (!this.transitionTo('opening')) return;

    for (const hook of openingHooks) {
      if ((await this.config[hook]?.(params, this)) === false) {
        this.transitionTo('open-rejected');
        return;
      }
      if (this.lifetime.isInactive) return;
    }

    // Query writes and MobX observers can destroy the route synchronously.
    runInAction(() => {
      if (extra?.query) {
        this.query.update(extra.query, extra.replace);
      }
      if (this.lifetime.isInactive) return;
      this.params = params;
      if (this.transitionTo('opened')) this.notifyOpened(isUpdate);
    });
  }

  private notifyOpened(isUpdate: boolean) {
    if (this.lifetime.isInactive) return;
    const hook = isUpdate ? this.config.afterUpdate : this.config.afterOpen;
    hook?.call(this.config, this.params, this);
  }

  private async confirmClosing(mode: 'manual' | 'automatic') {
    if (this.status === 'closed') return true;
    const lastStatus = this.status;

    // An explicit close that has already started may finish after manual disposal.
    const canFinish = () =>
      !this.lifetime.isAborted &&
      (mode === 'manual' || !this.lifetime.isInactive);
    this.transitionTo('closing');

    const approved =
      canFinish() && (await this.config.beforeClose?.()) !== false;
    if (!approved || !canFinish() || this.config.close?.(this) === false) {
      this.transitionTo(lastStatus);
      return;
    }

    runInAction(() => {
      if (!this.lifetime.isInactive) this.status = 'closed';
      if (canFinish()) this.params = null;
    });

    if (!canFinish()) return;
    this.config.afterClose?.();

    return true;
  }

  destroy() {
    this.lifetime.dispose();
  }

  private transitionTo(status: VirtualRoute<TParams>['status']) {
    if (this.lifetime.isInactive) return false;
    runInAction(() => {
      this.status = status;
    });
    return !this.lifetime.isInactive;
  }
}

export const createVirtualRoute = <
  TParams extends AnyObject | EmptyObject = EmptyObject,
  TQueryParams extends Record<string, any> = AnyObject,
>(
  config?: VirtualRouteConfiguration<TParams>,
) => new VirtualRoute<TParams, TQueryParams>(config);
