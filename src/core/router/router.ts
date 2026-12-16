import {
  buildSearchString,
  type History,
  type IQueryParams,
} from 'mobx-location-history';
import * as annotation from 'yummies/mobx';
import { applyObservable, type ObservableAnnotationsArray } from 'yummies/mobx';
import { routeConfig } from '../config/index.js';
import { resolveQuery, writeHistory } from '../navigation.js';
import type { RoutesCollection } from '../route-group/index.js';
import type {
  RouterConfiguration,
  RouterNavigateOptions,
} from './router.types.js';

const annotations: ObservableAnnotationsArray<Router<any>> = [
  [annotation.computedStruct, 'location'],
];

/** [Router for a collection of routes](https://js2me.github.io/mobx-route/core/Router.html) */
export class Router<TRoutesCollection extends RoutesCollection> {
  routes: TRoutesCollection;
  history: History;
  query: IQueryParams;

  constructor(config: RouterConfiguration<TRoutesCollection>) {
    this.routes = config.routes;
    this.history = config.history ?? routeConfig.get().history;
    this.query = config.queryParams ?? routeConfig.get().queryParams;

    applyObservable(this, annotations);
  }

  get location() {
    return this.history.location;
  }

  navigate(url: string, options?: RouterNavigateOptions) {
    const query = resolveQuery(
      this.query,
      options?.query,
      options?.mergeQuery ?? routeConfig.get().mergeQuery,
    );
    writeHistory(this.history, url + buildSearchString(query ?? {}), options);
  }
}

export const createRouter = <TRoutesCollection extends RoutesCollection>(
  config: RouterConfiguration<TRoutesCollection>,
) => new Router(config);
