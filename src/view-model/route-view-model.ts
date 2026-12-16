import {
  type AnyAbstractRouteEntity,
  type IQueryParams,
  type RouteParams,
  routeConfig,
} from 'mobx-route';
import {
  type ViewModel,
  ViewModelBase,
  viewModelsConfig,
} from 'mobx-view-model';
import {
  applyObservable,
  computed,
  computedStruct,
  type ObservableAnnotationsArray,
} from 'yummies/mobx';
import type { Class } from 'yummies/types';

const annotations = [
  [computedStruct, 'pathParams'],
  [computed, 'query'],
] satisfies ObservableAnnotationsArray<RouteBindings<AnyAbstractRouteEntity>>;

type RouteBindings<TRoute extends AnyAbstractRouteEntity> = {
  readonly route: TRoute;
  _lastPayload: RouteParams<TRoute>;
  payload: RouteParams<TRoute>;
  query: IQueryParams;
  pathParams: RouteParams<TRoute>;
  isMounted: boolean;
};

/**
 * [Bind a route to a view model](https://js2me.github.io/mobx-route/view-model/RouteViewModel).
 * @example
 * ```ts
 * class MyVM extends withRoute(someRoute)(ViewModelBase) {}
 * class ProductPageVM extends withRoute(productRoute)(AppVM) {}
 * ```
 */
export function withRoute<TRoute extends AnyAbstractRouteEntity>(
  route: TRoute,
) {
  return <TBase extends Class<ViewModel<any, any>>>(
    Base: TBase,
  ): TBase & Class<InstanceType<TBase> & RouteBindings<TRoute>> => {
    class RouteViewModelMixin extends Base {
      /** [Route bound to this view model](https://js2me.github.io/mobx-route/view-model/RouteViewModel#route) */
      readonly route = route;

      /** Caches the latest known route params. */
      _lastPayload = {} as RouteParams<TRoute>;

      constructor(...args: any[]) {
        super(...args);

        // v11 keeps vmConfig internal; the exported config supplies its defaults.
        const config = (this as any).vmConfig?.observable?.viewModels ?? {
          ...viewModelsConfig.observable.viewModels,
          ...args[0]?.vmConfig?.observable?.viewModels,
        };

        if (config.custom) {
          config.custom(this, annotations);
        } else if (!config.disableWrapping) {
          applyObservable(this, annotations, config.useDecorators);
        }
      }

      /** Current route params with fallback to the last cached value. */
      override get payload(): RouteParams<TRoute> {
        const params = 'params' in this.route ? this.route.params : null;
        if (params != null) this._lastPayload = params as RouteParams<TRoute>;
        return this._lastPayload;
      }

      /** [Route or global query parameters](https://js2me.github.io/mobx-route/view-model/RouteViewModel#query) */
      get query(): IQueryParams {
        return 'query' in this.route
          ? this.route.query
          : routeConfig.get().queryParams;
      }

      /** [Alias for `payload`](https://js2me.github.io/mobx-route/view-model/RouteViewModel#pathparams) */
      get pathParams() {
        return this.payload;
      }

      /** Mounted state including the route opened status. */
      override get isMounted() {
        return super.isMounted && this.route.isOpened;
      }
    }

    return RouteViewModelMixin as any;
  };
}

// The subclass supplies the route after base initialization.
const RouteViewModelBase = withRoute({} as any)(ViewModelBase);

/**
 * [Route-aware view model](https://js2me.github.io/mobx-route/view-model/RouteViewModel).
 * @example
 * ```ts
 * class MyVM extends RouteViewModel<typeof myRoute> {
 *   route = myRoute;
 * }
 * ```
 */
export abstract class RouteViewModel<
  TRoute extends AnyAbstractRouteEntity = AnyAbstractRouteEntity,
> extends RouteViewModelBase {
  abstract override readonly route: TRoute;
}
