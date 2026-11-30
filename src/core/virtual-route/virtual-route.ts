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
    this.setStatus('unknown');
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

  private manualTransitions = 0;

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
        this.readInitialState();
        applyObservable(this, annotations);
        if (this.lifetime.isInactive) return;

        this.lifetime.add(
          reaction(
            () =>
              this.lifetime.isInactive ? undefined : this.openChecker?.(this),
            action((isOpened) => this.onOuterOpenChanged(isOpened)),
            { fireImmediately: true },
          ),
        );
        if (this.lifetime.isInactive) return;

        this.lifetime.add(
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

    this.openChecker = this.config.checkOpened;
    const isOpened = this.openChecker?.(this);
    if (this.lifetime.isInactive) return;
    this.isOuterOpened = isOpened;
    this.status = isOpened ? 'opened' : 'unknown';
  }

  private onOuterOpenChanged(isOpened: boolean | undefined) {
    if (this.lifetime.isInactive) return;
    this.isOuterOpened = isOpened;
    if (
      this.lifetime.isInactive ||
      this.manualTransitions ||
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
    this.manualTransitions++;
    try {
      return await run();
    } finally {
      this.manualTransitions--;
    }
  }

  private async confirmOpening(trx: VirtualRouteTrx) {
    if (this.lifetime.isInactive) return;
    const isUpdate = this.status === 'opened';
    this.setStatus('opening');
    if (this.lifetime.isInactive) return;
    const canOpen = await this.config.beforeOpen?.(trx.params, this);
    if (this.lifetime.isInactive) return;

    const opened =
      canOpen !== false &&
      (await this.config.open?.(trx.params, this)) !== false;
    if (this.lifetime.isInactive) return;
    if (!opened) {
      this.setStatus('open-rejected');
      return;
    }

    runInAction(() => {
      if (trx.extra?.query) {
        this.query.update(trx.extra.query, trx.extra.replace);
      }
      if (this.lifetime.isInactive) return;
      this.params = trx.params;
      if (this.lifetime.isInactive) return;
      this.status = 'opened';
      this.notifyOpened(isUpdate);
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
    const isCancelled = () =>
      mode === 'manual' ? this.lifetime.isAborted : this.lifetime.isInactive;
    this.setStatus('closing');
    if (isCancelled()) return;
    const canClose = await this.config.beforeClose?.();
    if (isCancelled()) return;

    const closed = canClose !== false && this.config.close?.(this) !== false;
    if (isCancelled()) return;
    if (!closed) {
      if (!this.lifetime.isInactive) this.setStatus(lastStatus);
      return;
    }

    runInAction(() => {
      if (!this.lifetime.isInactive) this.status = 'closed';
      if (!isCancelled()) this.params = null;
    });

    if (isCancelled()) return;
    this.config.afterClose?.();

    return true;
  }

  destroy() {
    this.lifetime.dispose();
  }

  private setStatus(status: VirtualRoute<TParams>['status']) {
    runInAction(() => {
      this.status = status;
    });
  }
}

export const createVirtualRoute = <
  TParams extends AnyObject | EmptyObject = EmptyObject,
  TQueryParams extends Record<string, any> = AnyObject,
>(
  config?: VirtualRouteConfiguration<TParams>,
) => new VirtualRoute<TParams, TQueryParams>(config);
