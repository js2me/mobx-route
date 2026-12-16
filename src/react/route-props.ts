import type { AnyAbstractRouteEntity } from 'mobx-route';
import type { IsPartial, Maybe } from 'yummies/types';

export type ParamsProp<P> =
  IsPartial<P> extends true ? { params?: Maybe<P> } : { params: P };

// Keep the current view mounted while the matching route is opening.
export function isActive(route: AnyAbstractRouteEntity) {
  return route.isOpened || ('isOpening' in route && route.isOpening);
}
