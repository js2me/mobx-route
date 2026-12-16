import { action, runInAction } from 'mobx';
import type { IQueryParams } from 'mobx-location-history';
import { callFunction } from 'yummies/common';
import * as annotation from 'yummies/mobx';
import { applyObservable, type ObservableAnnotationsArray } from 'yummies/mobx';
import type { AnyObject, EmptyObject, Maybe } from 'yummies/types';
import { routeConfig } from '../config/index.js';
import type { WithParams } from '../navigation.js';
import { RouteLifetime, type RouteStatus } from '../route-lifetime.js';
import type {
  AbstractVirtualRoute,
  VirtualOpenExtraParams,
  VirtualRouteConfiguration,
  VirtualRouteTrx,
} from './virtual-route.types.js';

type Status = RouteStatus | 'opened' | 'closing';

const annotations: ObservableAnnotationsArray<VirtualRoute<any>> = [
  [annotation.observable, 'params'],
  [annotation.observableRef, 'status', 'openChecker', 'isOuterOpened'],
  [annotation.computed, 'isOpened', 'isOpening', 'isClosing'],
  [action, 'setOpenChecker', 'open', 'close', 'destroy'],
];
const openingHooks = ['beforeOpen', 'open'] as const;

/** [Route with custom activation logic](https://js2me.github.io/mobx-route/core/VirtualRoute.html) */
export class VirtualRoute<
  TParams extends AnyObject | EmptyObject = EmptyObject,
  TQueryParams extends Record<string, any> = AnyObject,
> implements AbstractVirtualRoute<TParams, TQueryParams>
{
  private readonly lifetime = new RouteLifetime((status: Status) => {
    this.status = status;
  });

  query: IQueryParams;
  params: TParams | null = null;
  protected status: Status = 'unknown';

  private openChecker: Maybe<VirtualRouteConfiguration<TParams>['checkOpened']>;
  // Undefined until the initial route state is observable.
  private observingChecker?: boolean;

  private skipAutoOpenClose = false;

  /** [Documentation](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isouteropened) */
  isOuterOpened: boolean | undefined;

  constructor(protected config: VirtualRouteConfiguration<TParams> = {}) {
    this.query = config.queryParams ?? routeConfig.get().queryParams;
    this.lifetime.initialize(config.abortSignal, this, () => {
      const hadChecker = this.readInitialState();
      applyObservable(this, annotations);
      this.observingChecker = false;
      if (hadChecker) this.observeOpenChecker();

      this.lifetime.watchUpdates(
        () => (this.status === 'opened' ? this.query.data : undefined),
        () => this.notifyOpened('afterUpdate'),
      );
      if (this.status === 'opened') this.notifyOpened('afterOpen');
    });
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
    if (this.observingChecker !== false) return;
    this.observingChecker = true;
    this.lifetime.activate(
      () => (this.lifetime.isInactive ? undefined : this.openChecker?.(this)),
      (isOpened) => this.onOuterOpenChanged(isOpened),
    );
  }

  private onOuterOpenChanged(isOpened: boolean | undefined) {
    if (this.lifetime.isInactive) return;
    this.isOuterOpened = isOpened;
    if (this.lifetime.isInactive || this.skipAutoOpenClose) return;

    const { status } = this;
    if (status === 'closing' || status === 'opening') return;
    if (isOpened && status !== 'opened') {
      void this.confirmOpening({
        params: this.params,
        ...this.config.getAutoOpenParams?.(this),
      });
    } else if (!isOpened && status !== 'closed' && status !== 'unknown') {
      void this.confirmClosing('automatic');
    }
  }

  /** [Documentation](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isopened) */
  get isOpened() {
    return (
      this.status === 'opened' &&
      this.isOuterOpened !== false &&
      !this.lifetime.isInactive
    );
  }

  /** [Documentation](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isopening) */
  get isOpening() {
    return this.status === 'opening' && !this.lifetime.isInactive;
  }

  /** [Documentation](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isclosing) */
  get isClosing() {
    return this.status === 'closing' && !this.lifetime.isInactive;
  }

  /** [Documentation](https://js2me.github.io/mobx-route/core/VirtualRoute.html#setopenchecker) */
  setOpenChecker(
    openChecker: Maybe<VirtualRouteConfiguration<TParams>['checkOpened']>,
  ) {
    this.openChecker = openChecker;
    if (openChecker) this.observeOpenChecker();
  }

  /** [Documentation](https://js2me.github.io/mobx-route/core/VirtualRoute.html#open) */
  async open(
    ...[params, extra]: WithParams<
      TParams,
      [extraParams?: VirtualOpenExtraParams<TQueryParams>]
    >
  ): Promise<void> {
    return this.runManualTransition(() =>
      this.confirmOpening({ params: params ?? null, extra }),
    );
  }

  /** [Documentation](https://js2me.github.io/mobx-route/core/VirtualRoute.html#close) */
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
    const onOpened = this.status === 'opened' ? 'afterUpdate' : 'afterOpen';
    if (!this.lifetime.transition('opening')) return;

    for (const hook of openingHooks) {
      if ((await this.config[hook]?.(params, this)) === false) {
        this.lifetime.transition('open-rejected');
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
      if (this.lifetime.transition('opened')) this.notifyOpened(onOpened);
    });
  }

  private notifyOpened(hook: 'afterOpen' | 'afterUpdate') {
    if (!this.lifetime.isInactive) this.config[hook]?.(this.params, this);
  }

  private async confirmClosing(mode: 'manual' | 'automatic') {
    const lastStatus = this.status;
    if (lastStatus === 'closed') return true;

    // An explicit close that has already started may finish after manual disposal.
    const canFinish = () =>
      mode === 'manual' ? !this.lifetime.isAborted : !this.lifetime.isInactive;
    this.lifetime.transition('closing');

    const approved =
      canFinish() && (await this.config.beforeClose?.()) !== false;
    if (!approved || !canFinish() || this.config.close?.(this) === false) {
      this.lifetime.transition(lastStatus);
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
}

export const createVirtualRoute = <
  TParams extends AnyObject | EmptyObject = EmptyObject,
  TQueryParams extends Record<string, any> = AnyObject,
>(
  config?: VirtualRouteConfiguration<TParams>,
) => new VirtualRoute<TParams, TQueryParams>(config);
