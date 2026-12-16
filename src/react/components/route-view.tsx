import { observer } from 'mobx-react-lite';
import type {
  AnyAbstractRouteEntity,
  AnyRoute,
  AnyVirtualRoute,
} from 'mobx-route';
import { isActive } from '../route-props.js';

export type RouteViewComponent<TRoute extends AnyAbstractRouteEntity> =
  React.ComponentType<RouteViewProps<TRoute>>;

interface RouteViewConfigWithoutRoute {
  children?: React.ReactNode | (() => React.ReactNode);
}

export interface RouteViewConfigWithRoute<
  TRoute extends AnyAbstractRouteEntity,
> {
  route: TRoute;
  view?: RouteViewComponent<TRoute>;
  /** Rendered while the route is closed. */
  fallback?: React.ReactNode;
  children?:
    | React.ReactNode
    | ((
        params: RouteViewProps<TRoute>['params'],
        route: TRoute,
      ) => React.ReactNode);
}

export type RouteViewConfig<TRoute extends AnyAbstractRouteEntity> =
  | RouteViewConfigWithRoute<TRoute>
  | RouteViewConfigWithoutRoute;

export type RouteViewProps<TRoute extends AnyAbstractRouteEntity> = {
  children?: React.ReactNode;
  params: TRoute extends AnyRoute
    ? Exclude<TRoute['params'], null | undefined>
    : TRoute extends AnyVirtualRoute
      ? TRoute['params']
      : never;
};

type RouteViewBaseComponent = <TRoute extends AnyAbstractRouteEntity>(
  props: RouteViewConfig<TRoute>,
) => React.ReactNode;

function RouteViewBase<TRoute extends AnyAbstractRouteEntity>(
  props: Readonly<RouteViewConfig<TRoute>>,
): React.ReactNode {
  if (!('route' in props)) {
    return typeof props.children === 'function'
      ? props.children()
      : props.children;
  }
  const { route, view: View, children, fallback } = props;
  if (!isActive(route)) return fallback ?? null;

  const params = (
    'params' in route ? route.params : {}
  ) as RouteViewProps<TRoute>['params'];
  if (View) return <View params={params}>{children as React.ReactNode}</View>;
  return typeof children === 'function' ? children(params, route) : children;
}

export const RouteView = observer(RouteViewBase) as RouteViewBaseComponent;
