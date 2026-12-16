import {
  createBrowserHistory,
  createQueryParams,
  isObservableHistory,
} from 'mobx-location-history';
import { createGlobalDynamicConfig } from 'yummies/complex';

import type { RouteGlobalConfig } from './config.types.js';

export const routeConfig = createGlobalDynamicConfig<RouteGlobalConfig>(
  (update, current) => {
    const history =
      update?.history ?? current?.history ?? createBrowserHistory();
    if (
      update?.history &&
      current?.history &&
      isObservableHistory(current.history)
    ) {
      current.history.destroy();
    }

    const queryParams =
      update?.queryParams ??
      (update?.history ? undefined : current?.queryParams);
    return {
      ...update,
      history,
      queryParams: queryParams ?? createQueryParams({ history }),
    };
  },
  Symbol.for('MOBX_ROUTE_CONFIG'),
);
