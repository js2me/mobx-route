import { observer } from 'mobx-react-lite';
import {
  type AnyRouteEntity,
  buildSearchString,
  isRouteEntity,
  type RouteNavigateParams,
  type RouteParams,
  routeConfig,
} from 'mobx-route';
import { isValidElement, Suspense, useEffect } from 'react';
import { isActive, type ParamsProp } from '../route-props.js';

type LayoutComponent =
  | React.ComponentType<{ children?: React.ReactNode }>
  | React.ComponentType<{ children: React.ReactNode }>;

interface BaseProps extends RouteNavigateParams {
  children: React.ReactNode;
  layout?: LayoutComponent;
  useLastOpened?: boolean;
  /** When true, wraps the active route content in `<Suspense fallback={fallback}>`. */
  suspense?: boolean;
  /** Fallback content for the Suspense boundary. Only used when `suspense` is true. */
  fallback?: React.ReactNode;
}

export type RouteViewGroupProps<TRoute extends AnyRouteEntity> = BaseProps &
  (
    | { otherwise?: string }
    | ({ otherwise?: TRoute } & ParamsProp<RouteParams<TRoute>>)
  );

type RouteViewGroupComponent = <TRoute extends AnyRouteEntity>(
  props: RouteViewGroupProps<TRoute>,
) => React.ReactNode;

export const RouteViewGroup = observer(
  ({
    children,
    layout: Layout,
    otherwise,
    useLastOpened,
    suspense,
    fallback,
    params,
    ...navigateParams
  }: BaseProps & { otherwise?: string | AnyRouteEntity; params?: any }) => {
    const nodes = Array.isArray(children) ? children : [children];
    let active: React.ReactNode = null;
    for (const child of nodes) {
      if (!isValidElement<{ route?: AnyRouteEntity }>(child)) continue;
      const route = child.props.route;
      if (isRouteEntity(route) && isActive(route)) {
        active = child;
        if (!useLastOpened) break;
      }
    }

    const hasActive = !!active;
    const isUrl = typeof otherwise === 'string';
    const target = isUrl ? undefined : otherwise;
    useEffect(() => {
      if (hasActive || !otherwise) return;
      let cancelled = false;
      queueMicrotask(() => {
        if (cancelled) return;
        if (isUrl) {
          const { query, replace, state } = navigateParams;
          const url = otherwise + buildSearchString(query ?? {});
          routeConfig.get().history[replace ? 'replace' : 'push'](url, state);
        } else if (!otherwise.isOpened) {
          otherwise.open(params, navigateParams);
        }
      });
      return () => {
        cancelled = true;
      };
    }, [hasActive, isUrl, target]);

    // A route fallback keeps the layout and its view models mounted.
    if (!active && isUrl && otherwise) return null;
    const node = active ?? nodes[nodes.length - 1] ?? null;
    const content = suspense ? (
      <Suspense fallback={fallback ?? null}>{node}</Suspense>
    ) : (
      node
    );
    return Layout ? <Layout>{content}</Layout> : content;
  },
) as RouteViewGroupComponent;
