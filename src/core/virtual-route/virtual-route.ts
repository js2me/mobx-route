import { action, reaction, runInAction } from 'mobx';
import type { IQueryParams } from 'mobx-location-history';
import { callFunction } from 'yummies/common';
import * as annotation from 'yummies/mobx';
import { applyObservable, type ObservableAnnotationsArray } from 'yummies/mobx';
import type { AnyObject, EmptyObject, IsPartial, Maybe } from 'yummies/types';
import { routeConfig } from '../config/index.js';
import type {
  AbstractVirtualRoute,
  VirtualOpenExtraParams,
  VirtualRouteConfiguration,
  VirtualRouteTrx,
} from './virtual-route.types.js';

const annotations: ObservableAnnotationsArray<VirtualRoute<any>> = [
  [annotation.observable, 'params'],
  [annotation.observableRef, 'status', 'trx', 'openChecker', 'isOuterOpened'],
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
  private isDestroyed?: boolean;
  private disposer?: VoidFunction;
  private unsubscribeAbort?: VoidFunction;

  query: IQueryParams;
  params: TParams | null;

  protected status:
    | 'opening'
    | 'open-rejected'
    | 'opened'
    | 'closing'
    | 'closed'
    | 'unknown';

  private openChecker: Maybe<VirtualRouteConfiguration<TParams>['checkOpened']>;

  private trx: Maybe<VirtualRouteTrx>;

  private skipAutoOpenClose: boolean;

  private isUpdate = false;

  private updateDisposer?: VoidFunction;

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isouteropened)
   */
  isOuterOpened: boolean | undefined;

  constructor(protected config: VirtualRouteConfiguration<TParams> = {}) {
    const signal = config.abortSignal;
    this.query = config.queryParams ?? routeConfig.get().queryParams;
    this.params = this.#isInactive
      ? null
      : (callFunction(config.initialParams, this) ?? null);
    this.openChecker = config.checkOpened;
    this.skipAutoOpenClose = false;
    this.isOuterOpened = this.#isInactive
      ? undefined
      : this.openChecker?.(this);
    this.status = this.isOuterOpened ? 'opened' : 'unknown';

    applyObservable(this, annotations);

    if (this.#isInactive) {
      this.#dispose();
      return;
    }

    this.disposer = reaction(
      () => this.openChecker?.(this),
      action((isOuterOpened) => {
        if (this.#isInactive) return;

        this.isOuterOpened = isOuterOpened;

        if (
          this.#isInactive ||
          this.skipAutoOpenClose ||
          this.status === 'closing' ||
          this.status === 'opening'
        ) {
          return;
        }

        if (this.isOuterOpened) {
          if (this.status === 'opened') {
            return;
          }
          void this.confirmOpening({
            params: this.params ?? null,
            ...this.config.getAutoOpenParams?.(this),
          });
        } else {
          if (this.status === 'closed' || this.status === 'unknown') {
            return;
          }
          void this.confirmClosing();
        }
      }),
      { fireImmediately: true },
    );
    this.updateDisposer = reaction(
      () => {
        if (this.status !== 'opened') return undefined;
        return this.query.data;
      },
      (value, prevValue) => {
        if (prevValue === undefined) return;
        if (value === undefined) return;
        this.config.afterUpdate?.(this.params, this);
      },
      {
        fireImmediately: false,
        equals: annotation.comparer.structural,
      },
    );
    if (this.#isInactive) {
      this.#dispose();
      return;
    }
    if (this.status === 'opened') {
      this.config.afterOpen?.(this.params, this);
    }

    if (this.#isInactive) {
      this.#dispose();
    } else if (signal) {
      const onAbort = () => this.destroy();
      signal.addEventListener('abort', onAbort, { once: true });
      this.unsubscribeAbort = () =>
        signal.removeEventListener('abort', onAbort);
    }
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isopened)
   */
  get isOpened() {
    return (
      !this.isDestroyed &&
      this.status === 'opened' &&
      this.isOuterOpened !== false
    );
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isopening)
   */
  get isOpening() {
    return this.status === 'opening';
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#isclosing)
   */
  get isClosing() {
    return this.status === 'closing';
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
    if (this.#isInactive) return;

    const params = (args[0] ?? null) as unknown as TParams;
    const extra: Maybe<VirtualOpenExtraParams> = args[1];

    this.isUpdate = this.status === 'opened';
    this.skipAutoOpenClose = true;

    this.trx = {
      params,
      extra,
      manual: true,
    };

    await this.confirmOpening(this.trx);

    this.skipAutoOpenClose = false;
  }

  /**
   * [**Documentation**](https://js2me.github.io/mobx-route/core/VirtualRoute.html#close)
   */
  async close() {
    this.skipAutoOpenClose = true;
    const result = await this.confirmClosing();
    this.skipAutoOpenClose = false;
    return result;
  }

  private async confirmOpening(trx: VirtualRouteTrx) {
    if (this.#isInactive) return;

    runInAction(() => {
      this.trx = undefined;
      this.status = 'opening';
    });

    if (this.#isInactive) return;
    const canOpen = await this.config.beforeOpen?.(trx.params, this);
    if (this.#isInactive) return;
    if (canOpen === false) {
      runInAction(() => {
        this.status = 'open-rejected';
        this.trx = undefined;
      });
      return;
    }

    const opened = await this.config.open?.(trx.params, this);
    if (this.#isInactive) return;
    if (opened === false) {
      runInAction(() => {
        this.status = 'open-rejected';
        this.trx = undefined;
      });
      return;
    }

    runInAction(() => {
      if (trx.extra?.query) {
        this.query.update(trx.extra.query, trx.extra.replace);
      }
      if (this.#isInactive) return;

      this.trx = undefined;
      this.params = trx.params;
      if (this.#isInactive) return;
      this.status = 'opened';
      if (this.#isInactive) return;

      if (this.isUpdate) {
        this.isUpdate = false;
        this.config.afterUpdate?.(this.params!, this);
      } else {
        this.config.afterOpen?.(this.params!, this);
      }
    });

    return true;
  }

  private async confirmClosing() {
    if (this.#isInactive) return;
    if (this.status === 'closed') {
      return true;
    }

    const lastStatus = this.status;

    runInAction(() => {
      this.status = 'closing';
    });

    // Only abort interrupts an in-flight close. A manual destroy still allows cleanup.
    if (this.#isAborted) return;
    const canClose = await this.config.beforeClose?.();
    if (this.#isAborted) return;

    const closed = canClose !== false && this.config.close?.(this) !== false;
    if (this.#isAborted) return;
    if (!closed) {
      // An in-flight close may finish after destroy(), but cannot restore state.
      if (!this.#isInactive) {
        runInAction(() => {
          this.status = lastStatus;
        });
      }
      return;
    }

    runInAction(() => {
      this.status = 'closed';
      if (!this.#isAborted) this.params = null;
    });

    if (this.#isAborted) return;
    this.config.afterClose?.();

    return true;
  }

  destroy() {
    this.#dispose();
  }

  get #isAborted() {
    return this.config.abortSignal?.aborted === true;
  }

  get #isInactive() {
    return this.isDestroyed || this.#isAborted;
  }

  #dispose() {
    this.isDestroyed = true;
    this.unsubscribeAbort?.();
    this.unsubscribeAbort = undefined;
    this.disposer?.();
    this.disposer = undefined;
    this.updateDisposer?.();
    this.updateDisposer = undefined;
    runInAction(() => {
      this.status = 'unknown';
      this.trx = undefined;
    });
  }
}

export const createVirtualRoute = <
  TParams extends AnyObject | EmptyObject = EmptyObject,
  TQueryParams extends Record<string, any> = AnyObject,
>(
  config?: VirtualRouteConfiguration<TParams>,
) => new VirtualRoute<TParams, TQueryParams>(config);
