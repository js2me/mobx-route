import * as annotation from 'yummies/mobx';
import { applyObservable, type ObservableAnnotationsArray } from 'yummies/mobx';
import type {
  AbstractRouteGroup,
  AnyRouteEntity,
  RoutesCollection,
} from './route-group.types.js';

declare const process: { env: { NODE_ENV?: string } };

const annotations: ObservableAnnotationsArray<RouteGroup<any>> = [
  [annotation.computed, 'isOpened', 'indexRoute', 'canNavigate'],
  [annotation.observableShallow, 'routes'],
];

/** [Group of related routes](https://js2me.github.io/mobx-route/core/groupRoutes.html) */
export class RouteGroup<TRoutesCollection extends RoutesCollection>
  implements AbstractRouteGroup<TRoutesCollection>
{
  constructor(
    public routes: TRoutesCollection,
    private _indexRoute?: AnyRouteEntity,
  ) {
    applyObservable(this, annotations);
  }

  /** [Whether any route or child in this group is open](https://js2me.github.io/mobx-route/core/groupRoutes.html#isopened) */
  get isOpened(): boolean {
    return Object.values(this.routes).some(
      (route) =>
        route.isOpened ||
        ('hasOpenedChildren' in route && route.hasOpenedChildren),
    );
  }

  /** [First index route](https://js2me.github.io/mobx-route/core/groupRoutes.html#indexroute) */
  get indexRoute(): AnyRouteEntity | undefined {
    return (this._indexRoute ??
      Object.values(this.routes).find(
        (route) => 'isIndex' in route && route.isIndex,
      )) as AnyRouteEntity | undefined;
  }

  /** [Whether `open()` can navigate to a route](https://js2me.github.io/mobx-route/core/groupRoutes.html#cannavigate) */
  get canNavigate(): boolean {
    return !!(this.indexRoute || this.navigableGroup);
  }

  private get navigableGroup(): RouteGroup<RoutesCollection> | undefined {
    for (const key in this.routes) {
      const route = this.routes[key];
      if (route instanceof RouteGroup && route.canNavigate) return route;
    }
    return undefined;
  }

  /** [Open the group’s index route or first navigable subgroup](https://js2me.github.io/mobx-route/core/groupRoutes.html#open) */
  open(...args: any[]) {
    const index = this.indexRoute;
    const target = index && 'open' in index ? index : this.navigableGroup;
    if (target) {
      target.open(...args);
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        'Warning #1: RouteGroup.open() cannot navigate\n' +
          'This group has no index route (`index: true` or `groupRoutes(routes, indexRoute)`) and no navigable nested RouteGroup, so open() does nothing.\n' +
          'See docs: https://js2me.github.io/mobx-route/warnings/1',
      );
    } else {
      console.warn('minified warning #1;see mobx-route docs');
    }
  }
}

/** [Create a route group](https://js2me.github.io/mobx-route/core/groupRoutes.html) */
export const groupRoutes = <TRoutesCollection extends RoutesCollection>(
  routes: TRoutesCollection,
  indexRoute?: AnyRouteEntity,
) => new RouteGroup<TRoutesCollection>(routes, indexRoute);
