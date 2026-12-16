import { isComputedProp, when } from 'mobx';
import {
  createBrowserHistory,
  createMemoryHistory,
} from 'mobx-location-history';
import { ViewModelBase } from 'mobx-view-model';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyObservable, type ObservableAnnotationsArray } from 'yummies/mobx';

import {
  createRoute,
  createVirtualRoute,
  groupRoutes,
  Route,
  routeConfig,
} from '../core/index.js';
import { mockHistory } from '../core/test-utils/mock-history.js';
import { RouteViewModel, withRoute } from './route-view-model.js';

describe('withRoute', () => {
  const history = mockHistory(createBrowserHistory());

  beforeEach(() => {
    routeConfig.update({
      history,
    });
    history.replace('/', null);
    globalThis.history.replaceState(null, '', '/');
    window.history.replaceState(null, '', '/');
    history.resetMock();
  });

  it('does not auto-unmount when route closes', async () => {
    const route = new Route('/test');
    await route.open();

    let didUnmounts = 0;

    class TestRouteViewModel extends withRoute(route)(ViewModelBase) {
      override didUnmount() {
        didUnmounts += 1;
      }
    }

    const vm = new TestRouteViewModel({} as any);
    (vm as any).mount();

    await when(() => vm.isMounted);

    history.push('/other', null);
    await when(() => !route.isOpened);

    expect(didUnmounts).toBe(0);
    route.destroy();
  });

  it('keeps last payload params after route closes', async () => {
    const history = createMemoryHistory();
    const route1 = createRoute('/test/:id', { history: history });
    const route2 = createRoute('/other/:slug', { history: history });

    class Route1VM extends withRoute(route1)(ViewModelBase) {}
    class Route2VM extends withRoute(route2)(ViewModelBase) {}
    const vm = new Route1VM({} as any);
    const vm2 = new Route2VM({} as any);

    expect(vm.payload).toEqual({});
    expect(vm.pathParams).toEqual({});
    expect(vm2.payload).toEqual({});
    expect(vm2.pathParams).toEqual({});

    await route1.open('/test/123');

    expect(vm.payload).toEqual({ id: '123' });
    expect(vm.pathParams).toEqual({ id: '123' });
    expect(vm2.payload).toEqual({});
    expect(vm2.pathParams).toEqual({});

    await route2.open('/other/next');

    expect(vm.payload).toEqual({ id: '123' });
    expect(vm.pathParams).toEqual({ id: '123' });
    expect(vm2.payload).toEqual({ slug: 'next' });
    expect(vm2.pathParams).toEqual({ slug: 'next' });
  });

  it('passes custom observable configuration to the route mixin', () => {
    const route = createRoute('/custom-config');
    const customApplyObservable = vi.fn(
      (context: any, annotations: ObservableAnnotationsArray) => {
        applyObservable(context, annotations);
      },
    );

    class CustomConfigRouteViewModel extends withRoute(route)(ViewModelBase) {}

    const vm = new CustomConfigRouteViewModel({
      vmConfig: {
        observable: {
          viewModels: { custom: customApplyObservable, disableWrapping: true },
        },
      },
    } as any);

    expect(
      customApplyObservable.mock.calls.some(
        ([context, annotations]) =>
          context === vm &&
          annotations.some(([, ...fields]) => fields.includes('pathParams')),
      ),
    ).toBe(true);
  });

  it('does not annotate route getters when wrapping is disabled', () => {
    const route = createRoute('/unwrapped');
    class UnwrappedRouteViewModel extends withRoute(route)(ViewModelBase) {}

    const vm = new UnwrappedRouteViewModel({
      vmConfig: {
        observable: {
          viewModels: { disableWrapping: true, useDecorators: false },
        },
      },
    } as any);

    expect(isComputedProp(vm, 'query')).toBe(false);
    expect(isComputedProp(vm, 'pathParams')).toBe(false);
    route.destroy();
  });

  it('uses global query for groups and remembers the last virtual route payload', async ({
    signal,
  }) => {
    const dialog = createVirtualRoute<{ id: number }>({ abortSignal: signal });
    const group = groupRoutes({ dialog });
    class DialogVM extends withRoute(dialog)(ViewModelBase) {}
    class GroupVM extends withRoute(group)(ViewModelBase) {}
    const vm = new DialogVM({} as any);
    const groupVM = new GroupVM({} as any);
    expect(groupVM.query).toBe(routeConfig.get().queryParams);
    expect(groupVM.payload).toEqual({});
    await dialog.open({ id: 7 });
    expect(vm.query).toBe(dialog.query);
    expect(vm.payload).toEqual({ id: 7 });
    await dialog.close();
    expect(vm.pathParams).toEqual({ id: 7 });
  });
});

describe('RouteViewModel', () => {
  const history = mockHistory(createBrowserHistory());

  beforeEach(() => {
    routeConfig.update({
      history,
    });
    history.replace('/', null);
    globalThis.history.replaceState(null, '', '/');
    window.history.replaceState(null, '', '/');
    history.resetMock();
  });

  it('does not auto-unmount when route closes', async () => {
    const route = new Route('/test');
    await route.open();

    let didUnmounts = 0;

    class TestRouteViewModel extends RouteViewModel<typeof route> {
      route = route;

      override didUnmount() {
        didUnmounts += 1;
      }
    }

    const vm = new TestRouteViewModel({} as any);
    (vm as any).mount();

    await when(() => vm.isMounted);

    history.push('/other', null);
    await when(() => !route.isOpened);

    expect(didUnmounts).toBe(0);
    route.destroy();
  });

  it('keeps last payload params after route closes', async () => {
    const history = createMemoryHistory();
    const route1 = createRoute('/test/:id', { history: history });
    const route2 = createRoute('/other/:slug', { history: history });

    class Route1VM extends RouteViewModel<typeof route1> {
      route = route1;
    }
    class Route2VM extends RouteViewModel<typeof route2> {
      route = route2;
    }
    const vm = new Route1VM({} as any);
    const vm2 = new Route2VM({} as any);

    expect(vm.payload).toEqual({});
    expect(vm.pathParams).toEqual({});
    expect(vm2.payload).toEqual({});
    expect(vm2.pathParams).toEqual({});

    await route1.open('/test/123');

    expect(vm.payload).toEqual({ id: '123' });
    expect(vm.pathParams).toEqual({ id: '123' });
    expect(vm2.payload).toEqual({});
    expect(vm2.pathParams).toEqual({});

    await route2.open('/other/next');

    expect(vm.payload).toEqual({ id: '123' });
    expect(vm.pathParams).toEqual({ id: '123' });
    expect(vm2.payload).toEqual({ slug: 'next' });
    expect(vm2.pathParams).toEqual({ slug: 'next' });
  });
});
