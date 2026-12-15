/** biome-ignore-all lint/nursery/noFloatingPromises: test assertions are intentionally floating */

import { observable, observe, reaction, runInAction, when } from 'mobx';
import {
  createBrowserHistory,
  createHashHistory,
  createMemoryHistory,
  createQueryParams,
} from 'mobx-location-history';
import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { sleep } from 'yummies/async';
import { routeConfig } from '../config/index.js';
import { RouteGroup } from '../route-group/route-group.js';
import { mockHistory } from '../test-utils/mock-history.js';
import { createVirtualRoute } from '../virtual-route/virtual-route.js';
import { createRoute, Route } from './route.js';
import type { InputPathParam } from './route.types.js';

describe('route', () => {
  const history = mockHistory(createBrowserHistory());

  beforeAll(() => {
    routeConfig.update({
      history,
    });
  });

  beforeEach(() => {
    history.replace('/', null);
    globalThis.history.replaceState(null, '', '/');
    window.history.replaceState(null, '', '/');

    history.resetMock();
  });

  it('empty string', async ({ signal }) => {
    const route = new Route('', { abortSignal: signal });
    expect(route.isOpened).toBe(true);
  });

  it('/test', async ({ signal }) => {
    const route = new Route('/test', { abortSignal: signal });
    await route.open();
    expect(history.push).toBeCalledWith('/test', null);
  });

  it('/test/:id/:bar{/:bar3}', async ({ signal }) => {
    const route = new Route('/test/:id/:bar{/:bar3}', { abortSignal: signal });
    await route.open({
      id: 1,
      bar: 'barg',
    });
    expect(history.push).toBeCalledWith('/test/1/barg', null);
    expectTypeOf(route.open).toBeFunction();
    expectTypeOf(route.open).parameter(0).toEqualTypeOf<
      | string
      | {
          id: InputPathParam;
          bar: InputPathParam;
          bar3?: InputPathParam;
        }
    >();
  });

  it('/test/*splat', async ({ signal }) => {
    const route = new Route('/test/*splat', { abortSignal: signal });
    await route.open({
      splat: [1, 2, 3],
    });
    expect(history.push).toBeCalledWith('/test/1/2/3', null);
  });

  it('/users{/:id}/delete', async () => {
    const route = new Route('/users{/:id}/delete');
    await route.open({
      id: 1,
    });
    expect(history.push).toBeCalledWith('/users/1/delete', null);

    history.resetMock();

    await route.open();
    expect(history.push).toBeCalledWith('/users/delete', null);

    history.resetMock();

    const childRoute = route.extend('/push/:id1{/:bar}');
    await childRoute.open({
      id1: 1,
      bar: 2,
      id: 3,
    });
    expect(history.push).toBeCalledWith('/users/3/delete/push/1/2', null);
  });

  it('/posts{/:slug}/*rest', async () => {
    const route = new Route('/posts{/:slug}/*rest');
    await route.open({
      slug: true,
      rest: [1, 2, 3, 'bar'],
    });
    expect(history.push).toBeCalledWith('/posts/true/1/2/3/bar', null);
    const otherRoute = new Route('/kek/pek');

    expect(otherRoute.isOpened).toBe(false);
    expect(route.isOpened).toBe(true);
    expect({
      path: route.path,
      params: route.params,
    }).toEqual({
      path: '/posts/true/1/2/3/bar',
      params: {
        rest: ['1', '2', '3', 'bar'],
        slug: 'true',
      },
    });
  });

  it('/test/:id/:bar + baseUrl + query params', async () => {
    const route = new Route('/test/:id/:bar', { baseUrl: '/mobx-view-model' });
    await route.open(
      {
        id: 1,
        bar: 'barg',
      },
      {
        query: { a: 1 },
      },
    );
    expect(history.push).toBeCalledWith(
      '/mobx-view-model/test/1/barg?a=1',
      null,
    );
    expect(route.isOpened).toBe(true);
  });

  it('/test/:id/:bar + baseUrl + query params + (query params tests)', async () => {
    const route = new Route('/test/:id/:bar', { baseUrl: '/mobx-view-model' });
    await route.open(
      {
        id: 1,
        bar: 'barg',
      },
      {
        query: { a: 1 },
      },
    );
    route.query.update({ a: 3, b: [1, 2, 3] });
    expect(location.search).toBe('?a=3&b=1%2C2%2C3');
    expect(route.query.data).toEqual({ a: '3', b: '1,2,3' });
  });

  it('hierarchy test', async () => {
    const routes = {
      private: new RouteGroup({
        index: new Route('/', { index: true }),
        techreview: new Route('/techreview'),
        techreviewTemplates: new Route('/techreview-templates'),
        employee: new Route('/employee'),
        matrices: new Route('/matrices'),
        orgstructure: new Route('/orgstructure'),
        roles: new RouteGroup({
          index: new Route('/roles', { index: true }),
          list: new Route('/roles/list'),
          create: new Route('/roles/create'),
          edit: new Route('/roles/edit/:id'),
        }),
        account: new Route('/account'),
      }),
      notFound: new Route('/not-found'),
      noAccess: new Route('/no-access'),
      login: new Route('/login'),
    };

    expect(history.location.pathname).toBe('/');
    // because location.pathname === '/' and private has index '/' route
    expect(routes.private.isOpened).toBe(true);
    expect(routes.private.routes.matrices.isOpened).toBe(false);

    history.push('/matrices', null);
    history.resetMock();

    expect(routes.private.isOpened).toBe(true);
    expect(routes.private.routes.matrices.isOpened).toBe(true);

    expect(routes.private.routes.techreview.isOpened).toBe(false);

    await routes.private.routes.index.open();

    expect(routes.private.isOpened).toBe(true);
    expect(routes.private.routes.index.isOpened).toBe(true);
    expect(routes.private.routes.techreview.isOpened).toBe(false);

    expect(history.push).toBeCalledWith('/', null);
    expect(location.href).toBe('http://localhost:3000/');
    history.resetMock();
  });

  it('test with root paths (/, "")', async () => {
    const routes = {
      home: new Route('/'),
      root: new Route(''),
      projects: new RouteGroup({
        index: new Route('/projects', { index: true }),
        new: new Route('/projects/new'),
        details: new Route('/projects/:projectId'),
      }),
    };

    history.replace('/', null);
    expect(location.href).toBe('http://localhost:3000/');
    expect(routes.home.isOpened).toBe(true);
    expect(routes.root.isOpened).toBe(true);
    expect(routes.projects.routes.index.isOpened).toBe(false);
  });

  it('parent test', async () => {
    history.push('/a/b/c', null);

    const routeA = new Route('/a');
    const routeB = routeA.extend('/b');
    const routeC = routeB.extend('/c');

    expect(routeA.hasOpenedChildren).toBe(true);
    expect(routeB.hasOpenedChildren).toBe(true);
    expect(routeC.hasOpenedChildren).toBe(false);

    expect(routeA.isOpened).toBe(true);
    expect(routeB.isOpened).toBe(true);
    expect(routeC.isOpened).toBe(true);
  });

  it('test param typings (no options)', () => {
    const foo = new Route<
      '/foo/:bar/:baz',
      { bar: number; baz: string; bad: string },
      { memData: { bar: number; baz: string; bad: string } }
    >('/foo/:bar/:baz', {});

    expectTypeOf(foo.open).toBeFunction();
    expectTypeOf(foo.open)
      .parameter(0)
      .toEqualTypeOf<{ bar: number; baz: string; bad: string } | string>();

    expectTypeOf(foo.params).toEqualTypeOf<null | {
      memData: { bar: number; baz: string; bad: string };
    }>();

    expect(foo).toBeDefined();
  });

  it('test param typings (with options)', () => {
    const foo = new Route('/foo/:bar/:baz', {
      params: (_params) => {
        return {
          bad: 1,
        };
      },
    });

    expectTypeOf(foo.open).toBeFunction();
    expectTypeOf(foo.open)
      .parameter(0)
      .toEqualTypeOf<{ bar: InputPathParam; baz: InputPathParam } | string>();

    expectTypeOf(foo.params).toEqualTypeOf<null | {
      bad: number;
    }>();

    expect(foo).toBeDefined();
  });

  it('test customized param typings', () => {
    const foo = new Route<'/', { foo: string }>('/', {});

    expectTypeOf(foo.open).toBeFunction();
    expectTypeOf(foo.open)
      .parameter(0)
      .toEqualTypeOf<{ foo: string } | string>();

    expectTypeOf(foo.params).toEqualTypeOf<null | {}>();

    expect(foo).toBeDefined();
  });

  it('update() type tests: null/undefined as first arg is valid for routes with required params', () => {
    const routeWithRequiredParam = new Route('/users/:id');

    // These should all be valid type-wise
    expectTypeOf(routeWithRequiredParam.update).toBeCallableWith(null, {
      query: { tab: 'settings' },
    });
    expectTypeOf(routeWithRequiredParam.update).toBeCallableWith(undefined, {
      query: { tab: 'settings' },
    });
    expectTypeOf(routeWithRequiredParam.update).toBeCallableWith();
    expectTypeOf(routeWithRequiredParam.update).toBeCallableWith(
      { id: '5' },
      { query: { tab: 'settings' } },
    );
    expectTypeOf(routeWithRequiredParam.update).toBeCallableWith({ id: '5' });

    // This should give a type error (wrong param shape)
    // @ts-expect-error - wrong param key
    routeWithRequiredParam.update({ wrong: 'param' });
  });

  it('update() type tests: null/undefined as first arg is valid for routes without required params', () => {
    const routeWithoutRequiredParams = new Route('/settings');

    expectTypeOf(routeWithoutRequiredParams.update).toBeCallableWith(null, {
      query: { theme: 'dark' },
    });
    expectTypeOf(routeWithoutRequiredParams.update).toBeCallableWith(undefined);
    expectTypeOf(routeWithoutRequiredParams.update).toBeCallableWith();
  });

  it('update() type tests: string URL overload still works', () => {
    const route = new Route('/users/:id');

    expectTypeOf(route.update).toBeCallableWith('/users/5?tab=settings');
    expectTypeOf(route.update).toBeCallableWith('/users/5', { replace: true });
    expectTypeOf(route.update).toBeCallableWith('/users/5', true, {
      tab: 'settings',
    });
  });

  it('extend typings: should merge parent and child input params', () => {
    const parent = new Route<
      '/users/:userId',
      { userId: number; locale: string },
      { userId: string }
    >('/users/:userId');
    const child = parent.extend('/posts/:postId');

    void (() => {
      child.open({ userId: 1, locale: 'en', postId: 2 });
      child.open('/users/1/posts/2');
    });

    expectTypeOf(child.open).parameter(0).toMatchTypeOf<
      | string
      | {
          userId: number;
          locale: string;
          postId: InputPathParam;
        }
    >();

    expect(child).toBeDefined();
  });

  it('extend typings: should keep optional params from optional segment', () => {
    const parent = new Route('/users/:userId');
    const child = parent.extend('/details{/:tab}');

    void (() => {
      child.open({ userId: 1 });
      child.open({ userId: 1, tab: 'overview' });
    });

    expectTypeOf(child.open).parameter(0).toMatchTypeOf<
      | string
      | {
          userId: InputPathParam;
          tab?: InputPathParam;
        }
    >();

    expect(child).toBeDefined();
  });

  it('extend typings: should infer merged params across chained extend calls', () => {
    const parent = new Route('/orgs/:orgId');
    const level2 = parent.extend('/teams/:teamId');
    const level3 = level2.extend('/members/:memberId');

    void (() => {
      level3.open({ orgId: 1, teamId: 2, memberId: 3 });
    });

    expectTypeOf(level3.open).parameter(0).toMatchTypeOf<
      | string
      | {
          orgId: InputPathParam;
          teamId: InputPathParam;
          memberId: InputPathParam;
        }
    >();

    expect(level3).toBeDefined();
  });

  it('extend typings: should infer path declaration literal for extended route', () => {
    const parent = new Route('/projects/:projectId');
    const child = parent.extend('/issues/:issueId');

    expectTypeOf(
      child.pathDeclaration,
    ).toEqualTypeOf<'/projects/:projectId/issues/:issueId'>();

    expect(child).toBeDefined();
  });

  it('extend typings: should infer custom output params from params config', () => {
    const parent = new Route('/users/:userId');
    const child = parent.extend('/posts/:postId', {
      params: (params) => {
        return {
          slug: `${params.userId}-${params.postId}`,
          ids: [params.userId, params.postId],
        };
      },
    });

    expectTypeOf(child.params).toEqualTypeOf<null | {
      slug: string;
      ids: string[];
    }>();

    expect(child).toBeDefined();
  });

  it('extend typings: should keep params in deep chain from service route', () => {
    const servicesRoute = new Route('/services');
    const serviceRoute = servicesRoute.extend('/details/:serviceId');
    const extended = serviceRoute
      .extend('/foo')
      .extend('/bar')
      .extend('/baz/:kekPek');

    expectTypeOf(
      extended.pathDeclaration,
    ).toEqualTypeOf<'/services/details/:serviceId/foo/bar/baz/:kekPek'>();

    void (() => {
      extended.open({ serviceId: 10, kekPek: 'abc' });
      extended.open({ serviceId: '10', kekPek: 55 });
      extended.open('/services/details/10/foo/bar/baz/55');
    });

    expectTypeOf(extended.open).parameter(0).toMatchTypeOf<
      | string
      | {
          serviceId: InputPathParam;
          kekPek: InputPathParam;
        }
    >();

    expect(extended).toBeDefined();
  });

  it('test mergeQuery', async () => {
    const route = new Route('/foo/bar/baz');
    const route2 = new Route('/asdfdsafdsa');
    const route3 = new Route('/route3');

    await route.open(null, { query: { a: 1, b: 2, c: 3 } });

    expect(history.push).toHaveBeenNthCalledWith(
      1,
      '/foo/bar/baz?a=1&b=2&c=3',
      null,
    );
    expect(history.location.search).toBe('?a=1&b=2&c=3');

    await route2.open(null, {
      query: { c: 4, d: 4, e: 5, f: 6 },
      mergeQuery: true,
    });

    expect(history.push).toHaveBeenNthCalledWith(
      2,
      '/asdfdsafdsa?a=1&b=2&c=4&d=4&e=5&f=6',
      null,
    );
    expect(history.location.search).toBe('?a=1&b=2&c=4&d=4&e=5&f=6');
    expect(route2.query.data).toStrictEqual({
      a: '1',
      b: '2',
      c: '4',
      d: '4',
      e: '5',
      f: '6',
    });

    await route3.open(null, {
      mergeQuery: true,
    });

    expect(history.push).toHaveBeenNthCalledWith(
      3,
      '/route3?a=1&b=2&c=4&d=4&e=5&f=6',
      null,
    );
    expect(history.location.search).toBe('?a=1&b=2&c=4&d=4&e=5&f=6');
    expect(route3.query.data).toStrictEqual({
      a: '1',
      b: '2',
      c: '4',
      d: '4',
      e: '5',
      f: '6',
    });

    history.resetMock();
  });

  it('nested path routes', async () => {
    const route = new Route('/foo');
    const route2 = route.extend('/bar');

    await route2.open();

    expect(route.isOpened).toBe(true);
    expect(route2.isOpened).toBe(true);
    expect(history.location.pathname).toBe('/foo/bar');
  });

  it('beforeOpen should work', async () => {
    const beforeOpenFn = vi.fn();

    const route = new Route('/foo', {
      beforeOpen: async (...args) => {
        await sleep(500);
        beforeOpenFn(...args);
      },
    });
    onTestFinished(() => route.destroy());

    expect(history.location.pathname).toBe('/');

    history.push('/foo');
    expect(history.location.pathname).toBe('/foo');

    expect(route.isOpened).toBe(false);

    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(beforeOpenFn).toBeCalledTimes(1);
    expect(beforeOpenFn).toBeCalledWith({
      params: {},
      query: {},
      state: null,
      url: '/foo',
      preferSkipHistoryUpdate: true,
    });

    expect(history.location.pathname).toBe('/foo');
  });

  it.each([
    '/app/?keep=yes#top',
    '/app',
  ])('keeps the initial entry when beforeOpen accepts %s', async (url) => {
    history.replace(url, { from: 'link' });
    const entry = { ...history.location };
    history.resetMock();

    const createUrl = vi.fn();
    const route = new Route('/', {
      baseUrl: '/app',
      exact: true,
      createUrl,
      beforeOpen: async () => true,
    });
    onTestFinished(() => route.destroy());
    await when(() => route.isOpened);

    expect(createUrl).not.toHaveBeenCalled();
    expect(history.push).not.toHaveBeenCalled();
    expect(history.replace).not.toHaveBeenCalled();
    expect(history.location).toEqual(entry);
    expect(history.createHref(history.location)).toBe(url);
  });

  it('preserves the forward entry when beforeOpen accepts a Back navigation', async () => {
    const url = '/app/users/42/details?tab=posts#latest';
    const history = createMemoryHistory({ initialEntries: [url, '/next'] });
    const queryParams = createQueryParams({ history });
    const next = { ...history.location };
    const route = new Route('/users/:id', {
      baseUrl: '/app',
      history,
      queryParams,
      beforeOpen: () => {},
    });
    onTestFinished(() => {
      route.destroy();
      queryParams.destroy();
      history.destroy();
    });

    history.back();
    await when(() => route.isOpened);
    expect(history.createHref(history.location)).toBe(url);
    expect(history.index).toBe(0);
    history.forward();
    expect(history.location).toEqual(next);
    expect(route.isOpened).toBe(false);
  });

  it('keeps the matched entry when beforeOpen returns the same transaction', async () => {
    history.replace('/app/files/a/b?filter=all#item', { checked: false });
    history.resetMock();
    const route = new Route('/files/*parts', {
      baseUrl: '/app',
      beforeOpen: (trx) => trx,
    });
    onTestFinished(() => route.destroy());
    await when(() => !route.isOpening);

    expect(route.isOpened).toBe(true);
    expect(history.push).not.toHaveBeenCalled();
    expect(history.replace).not.toHaveBeenCalled();
  });

  it('honors a state update returned in the matched transaction', async () => {
    const url = '/app/users/42/details?tab=posts#latest';
    history.replace(url);
    history.resetMock();
    const route = new Route('/users/:id', {
      baseUrl: '/app',
      beforeOpen: (trx) => {
        trx.state = { checked: true };
        trx.replace = true;
        return trx;
      },
    });
    onTestFinished(() => route.destroy());
    await when(() => route.isOpened);

    expect(history.replace).toHaveBeenCalledExactlyOnceWith(url, {
      checked: true,
    });
    expect(history.push).not.toHaveBeenCalled();
  });

  it('isolates in-place state edits from the original history entry', async () => {
    const url = '/app/profile#settings';
    history.replace(url, { page: { checked: false } });
    history.resetMock();
    const original = history.location.state;
    const route = new Route('/profile', {
      baseUrl: '/app',
      beforeOpen: (trx) => {
        trx.state.page.checked = true;
        return trx;
      },
    });
    onTestFinished(() => route.destroy());
    await when(() => route.isOpened);

    expect(history.push).toHaveBeenCalledExactlyOnceWith(url, {
      page: { checked: true },
    });
    expect(original).toEqual({ page: { checked: false } });
  });

  it('validates the latest match before opening it', async () => {
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<boolean>();
    const checked: string[] = [];
    const afterOpen = vi.fn();
    history.replace('/app/users/42');
    const route = new Route('/users/:id', {
      baseUrl: '/app',
      beforeOpen: async (trx) => {
        checked.push(String(trx.params?.id));
        if (trx.params?.id === '43') return second.promise;
        await first.promise;
        trx.state = { checked: true };
        trx.replace = true;
        return trx;
      },
      afterOpen,
    });
    onTestFinished(() => route.destroy());

    history.push('/app/users/43', { checked: false });
    history.resetMock();
    first.resolve();
    await first.promise;
    await Promise.resolve();
    expect(checked).toEqual(['42', '43']);
    expect(route.isOpening).toBe(true);
    expect(afterOpen).not.toHaveBeenCalled();

    second.resolve(false);
    await when(() => !route.isOpening);
    expect(route.isOpened).toBe(false);
    expect(afterOpen).not.toHaveBeenCalled();
    expect(history.replace).not.toHaveBeenCalled();
    expect(history.push).not.toHaveBeenCalled();
    expect(history.location.state).toEqual({ checked: false });
  });

  it('ignores an older redirect after a newer query was accepted', async () => {
    const pending = Promise.withResolvers<{ url: string }>();
    const afterOpen = vi.fn();
    history.replace('/app/page?view=old');
    const route = new Route('/page', {
      baseUrl: '/app',
      beforeOpen: (trx) => (trx.query?.view === 'old' ? pending.promise : true),
      afterOpen,
    });
    onTestFinished(() => route.destroy());

    history.replace('/app/page?view=new');
    history.resetMock();
    await Promise.resolve();
    expect(route.isOpened).toBe(true);

    pending.resolve({ url: '/obsolete' });
    await pending.promise;
    expect(history.push).not.toHaveBeenCalled();
    expect(history.replace).not.toHaveBeenCalled();
    expect(afterOpen).toHaveBeenCalledOnce();
  });

  it('honors a redirect returned in the matched transaction', async () => {
    history.replace('/app/private');
    history.resetMock();
    const route = new Route('/private', {
      baseUrl: '/app',
      beforeOpen: (trx) => {
        trx.url = '/login#help';
        trx.replace = true;
        return trx;
      },
    });
    onTestFinished(() => route.destroy());
    await when(() => !route.isOpening);

    expect(history.replace).toHaveBeenCalledExactlyOnceWith(
      '/login#help',
      null,
    );
    expect(history.push).not.toHaveBeenCalled();
  });

  it.each([
    ['params', '/app/files/a/c?tab=old'],
    ['query', '/app/files/a/b?tab=new'],
  ])('applies in-place %s changes from beforeOpen on a matched route', async (field, url) => {
    history.replace('/app/files/a/b?tab=old');
    history.resetMock();
    const route = new Route('/files/*parts', {
      baseUrl: '/app',
      beforeOpen: (trx) => {
        if (field === 'params' && trx.params) trx.params.parts[1] = 'c';
        if (field === 'query' && trx.query) trx.query.tab = 'new';
      },
    });
    onTestFinished(() => route.destroy());
    await when(() => route.isOpened);

    expect(history.push).toHaveBeenCalledExactlyOnceWith(url, null);
  });

  it('beforeOpen should be able to reject opening route', async () => {
    const route = new Route('/foo', {
      beforeOpen: async () => {
        await sleep(500);
        return false;
      },
    });
    onTestFinished(() => route.destroy());

    expect(history.location.pathname).toBe('/');

    history.push('/foo');

    expect(history.location.pathname).toBe('/foo');

    expect(route.isOpened).toBe(false);

    expect(route.isOpened).toBe(false);
    expect(history.location.pathname).toBe('/foo');
  });

  it('beforeOpen should be able to redirect to another route', async () => {
    vi.useFakeTimers();

    const beforeOpenCall = vi.fn();

    const route = new Route('/foo', {
      beforeOpen: async () => {
        await sleep(500);
        beforeOpenCall();
        return {
          url: '/baz',
          replace: true,
        };
      },
    });
    onTestFinished(() => {
      route.destroy();
      vi.useRealTimers();
    });

    expect(history.location.pathname).toBe('/');

    history.push('/foo');

    expect(history.location.pathname).toBe('/foo');

    expect(route.isOpened).toBe(false);

    await vi.runAllTimersAsync();

    expect(route.isOpened).toBe(false);

    expect(history.location.pathname).toBe('/baz');

    expect(beforeOpenCall).toBeCalledTimes(1);
  });

  it('should not call beforeOpen twice after manual open', async () => {
    const beforeOpen = vi.fn();
    const route = new Route('/foo', {
      beforeOpen,
    });

    await route.open();
    await when(() => route.isOpened);

    expect(beforeOpen).toHaveBeenCalledTimes(1);
  });

  it('should allow path-based open after manual open', async () => {
    const beforeOpen = vi.fn();
    const route = new Route('/foo', {
      beforeOpen,
    });

    await route.open();
    await when(() => route.isOpened);

    beforeOpen.mockClear();

    history.push('/bar');
    await when(() => !route.isOpened);

    history.push('/foo');
    await when(() => route.isOpened);

    expect(beforeOpen).toHaveBeenCalledTimes(1);
  });

  it('should allow path-based open after manual open rejection', async () => {
    let isFirstCall = true;
    const beforeOpen = vi.fn(() => {
      if (isFirstCall) {
        isFirstCall = false;
        return false;
      }
    });
    const route = new Route('/foo', {
      beforeOpen,
    });

    await route.open();
    await when(() => !route.isOpening);

    expect(route.isOpened).toBe(false);
    expect(beforeOpen).toHaveBeenCalledTimes(1);

    history.push('/foo');
    await when(() => route.isOpened);

    expect(beforeOpen).toHaveBeenCalledTimes(2);
    expect(route.isOpened).toBe(true);
  });

  it('should keep home opened after manual and link navigation (hash)', async () => {
    const hashHistory = mockHistory(createHashHistory());
    const hashQuery = createQueryParams({ history: hashHistory });

    const routeConfigWithHash = {
      exact: true,
      history: hashHistory,
      queryParams: hashQuery,
    };

    const aboutRoute = createRoute('/about', routeConfigWithHash);
    const homeRoute = createRoute('/', routeConfigWithHash);
    const quizRoute = createRoute('/quiz', routeConfigWithHash);

    hashHistory.replace('/', null);

    await quizRoute.open();
    await homeRoute.open(null, { replace: true });

    hashHistory.push('/about', null);
    await when(() => aboutRoute.isOpened);

    hashHistory.push('/', null);
    await when(() => homeRoute.isOpened);

    expect(homeRoute.isOpened).toBe(true);
    expect(aboutRoute.isOpened).toBe(false);
    expect(quizRoute.isOpened).toBe(false);
  });

  it('should keep quiz opened after link chain and manual quiz open', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    history.push('/');
    await when(() => homeRoute.isOpened);

    history.push('/quiz');
    await when(() => quizRoute.isOpened);

    history.push('/about');
    await when(() => aboutRoute.isOpened);

    await quizRoute.open();
    await when(() => quizRoute.isOpened);

    expect(quizRoute.isOpened).toBe(true);
    expect(homeRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
  });

  it('should open home after manual home following link chain', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    history.push('/quiz');
    await when(() => quizRoute.isOpened);

    history.push('/about');
    await when(() => aboutRoute.isOpened);

    await homeRoute.open();
    await when(() => homeRoute.isOpened);

    expect(homeRoute.isOpened).toBe(true);
    expect(quizRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
  });

  it('should open home after manual quiz then link home', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    await quizRoute.open();
    await when(() => quizRoute.isOpened);

    history.push('/');
    await when(() => homeRoute.isOpened);

    expect(homeRoute.isOpened).toBe(true);
    expect(quizRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
  });

  it('should open home after manual replace', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    history.push('/quiz');
    await when(() => quizRoute.isOpened);

    await homeRoute.open(null, { replace: true });
    await when(() => homeRoute.isOpened);

    expect(homeRoute.isOpened).toBe(true);
    expect(quizRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
  });

  it('should open about after manual quiz and link about', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    await quizRoute.open();
    await when(() => quizRoute.isOpened);

    history.push('/about');
    await when(() => aboutRoute.isOpened);

    expect(aboutRoute.isOpened).toBe(true);
    expect(homeRoute.isOpened).toBe(false);
    expect(quizRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
  });

  it('should keep quiz opened after manual quiz on same path', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    history.push('/quiz');
    await when(() => quizRoute.isOpened);

    await quizRoute.open();
    await when(() => quizRoute.isOpened);

    expect(quizRoute.isOpened).toBe(true);
    expect(homeRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
  });

  it('should open quiz after link replace and manual string open', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    history.replace('/quiz', null);
    await when(() => quizRoute.isOpened);

    history.push('/about');
    await when(() => aboutRoute.isOpened);

    await quizRoute.open('/quiz?mode=fast');
    await when(() => quizRoute.isOpened);

    expect(quizRoute.isOpened).toBe(true);
    expect(homeRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
  });

  it('should open about after manual home replace and link about', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    await quizRoute.open();
    await when(() => quizRoute.isOpened);

    await homeRoute.open(null, { replace: true });
    await when(() => homeRoute.isOpened);

    history.push('/about?from=home');
    await when(() => aboutRoute.isOpened);

    expect(aboutRoute.isOpened).toBe(true);
    expect(homeRoute.isOpened).toBe(false);
    expect(quizRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
  });

  it('should open home after manual quiz and history replace home', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/about');
    await when(() => aboutRoute.isOpened);

    await quizRoute.open();
    await when(() => quizRoute.isOpened);

    history.replace('/', null);
    await when(() => homeRoute.isOpened);

    expect(homeRoute.isOpened).toBe(true);
    expect(quizRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
  });

  it('should open quiz after sequential manual opens', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    await homeRoute.open();
    await when(() => homeRoute.isOpened);

    await quizRoute.open();
    await when(() => quizRoute.isOpened);

    expect(quizRoute.isOpened).toBe(true);
    expect(homeRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
  });

  it('should open quiz after manual open from about link', async () => {
    const homeRoute = createRoute('/', { exact: true });
    const quizRoute = createRoute('/quiz', { exact: true });
    const aboutRoute = createRoute('/about', { exact: true });

    history.push('/');
    await when(() => homeRoute.isOpened);

    history.push('/about');
    await when(() => aboutRoute.isOpened);

    await quizRoute.open();
    await when(() => quizRoute.isOpened);

    expect(quizRoute.isOpened).toBe(true);
    expect(homeRoute.isOpened).toBe(false);
    expect(aboutRoute.isOpened).toBe(false);
    expect(quizRoute.isOpening).toBe(false);
    expect(homeRoute.isOpening).toBe(false);
    expect(aboutRoute.isOpening).toBe(false);
  });

  it('should be called afterOpen if route is opened at start', async () => {
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');

    const afterOpenFn = vi.fn();

    const route = createRoute('/foo', {
      afterOpen: afterOpenFn,
    });

    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');
    history.push('/foo?modal=new-thing');

    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);
    expect(afterOpenFn).toBeCalledTimes(1);
  });

  it('should set isOpening immediately for manual navigation', async () => {
    vi.useFakeTimers();

    const route = new Route('/opening', {
      beforeOpen: async () => {
        await sleep(50);
      },
    });

    const openPromise = route.open();

    expect(route.isOpening).toBe(true);
    expect(route.isOpened).toBe(false);

    await vi.runAllTimersAsync();
    await openPromise;

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(true);

    vi.useRealTimers();
  });

  it('should set isOpening immediately for history navigation', async () => {
    vi.useFakeTimers();

    const route = new Route('/auto-opening', {
      beforeOpen: async () => {
        await sleep(50);
      },
    });

    history.push('/auto-opening');

    expect(route.isOpening).toBe(true);
    expect(route.isOpened).toBe(false);

    await vi.runAllTimersAsync();

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(true);

    vi.useRealTimers();
  });

  it('on history Back target isOpening immediately (no all-closed gap)', async () => {
    let resolveProductOpen!: () => void;
    const product = new Route('/products/:id', {
      exact: true,
      beforeOpen: () =>
        new Promise<void>((resolve) => {
          resolveProductOpen = resolve;
        }),
    });
    const cart = new Route('/cart', { exact: true });

    history.push('/products/1');
    await when(() => product.isOpening);
    resolveProductOpen();
    await when(() => product.isOpened);

    history.push('/cart');
    await when(() => cart.isOpened);
    expect(product.isOpened).toBe(false);
    expect(product.isOpening).toBe(false);

    history.back();
    await when(() => product.isOpening);

    expect(history.location.pathname).toBe('/products/1');
    expect(cart.isOpened).toBe(false);
    expect(product.isOpened).toBe(false);
    expect(product.isOpening).toBe(true);

    resolveProductOpen();
    await when(() => product.isOpened);
    expect(product.isOpening).toBe(false);
  });

  it('isOpening is false after beforeOpen rejects even if path still matches', async () => {
    const route = new Route('/private', {
      beforeOpen: async () => false,
    });

    history.push('/private');
    await when(() => !route.isOpening);

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);
  });

  it('isOpening is false when custom params() rejects the match', async () => {
    const route = new Route('/item/:id', {
      params: () => null,
    });

    history.push('/item/1');

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);
  });

  it('two routes opens should not affect each other', async () => {
    const rout1 = createRoute('/foo');
    const rout2 = createRoute('/bar');

    await rout1.open();
    await rout2.open();

    expect(rout1.isOpened).toBe(false);
    expect(rout2.isOpened).toBe(true);

    await rout2.open();
    await rout1.open();

    expect(rout1.isOpened).toBe(true);
    expect(rout2.isOpened).toBe(false);
  });

  it('should respect custom checkOpened function', async () => {
    const route = new Route('/test/:id', {
      checkOpened: (parsedData) => {
        return parsedData.params.id === '123';
      },
    });

    history.push('/test/456');
    expect(route.isOpened).toBe(false);

    history.push('/test/123');
    expect(route.isOpened).toBe(true);
  });

  it('should use fallbackPath when compilation fails', async () => {
    const route = new Route('/test/:id', {
      fallbackPath: '/fallback',
    });

    // null should cause compilation issue
    await route.open({ id: null });

    expect(history.push).toHaveBeenCalledWith('/fallback', null);
  });

  it('should handle hash routing correctly', async () => {
    const route = new Route('/hash', { hash: true });

    history.push('#/hash');

    expect(route.isOpened).toBe(true);
    expect(route.path).toBe('/hash');
  });

  it('should respect exact matching flag', async () => {
    const route = new Route('/test', { exact: true });

    history.push('/testing');
    expect(route.isOpened).toBe(false);

    history.push('/test');
    expect(route.isOpened).toBe(true);
  });

  it('should use custom createUrl function', async () => {
    const customCreateUrl = vi.fn((params, _query) => {
      return {
        ...params,
        baseUrl: '/custom',
        params: { ...params.params, customParam: 'value' },
      };
    });

    const route = new Route('/test/:id', {
      createUrl: customCreateUrl,
    });

    const url = route.createUrl({ id: '123' });

    expect(customCreateUrl).toHaveBeenCalled();
    expect(url).toContain('/custom/test/123');
  });

  it('should call afterClose when route closes', async () => {
    const afterCloseFn = vi.fn();

    const route = new Route('/test', {
      afterClose: afterCloseFn,
    });

    await route.open();
    expect(route.isOpened).toBe(true);

    history.push('/other');

    await when(() => !route.isOpened);

    expect(afterCloseFn).toHaveBeenCalled();
  });

  it('should properly handle abort signal', async () => {
    const abortController = new AbortController();

    const route = new Route('/test', {
      abortSignal: abortController.signal,
    });

    abortController.abort();

    await route.open();

    expect(route.isOpened).toBe(false);
  });

  it.each([
    'path',
    'virtual',
  ])('destroys a %s route even if an earlier listener stops abort propagation', async (kind) => {
    const controller = new AbortController();
    const { signal } = controller;
    signal.addEventListener('abort', (event) =>
      event.stopImmediatePropagation(),
    );
    const route =
      kind === 'path'
        ? createRoute('/test', { abortSignal: signal })
        : createVirtualRoute({ abortSignal: signal });
    await route.open();
    const onClosed = vi.fn();
    onTestFinished(when(() => !route.isOpened, onClosed));

    controller.abort();

    expect(route.isOpened).toBe(false);
    expect(onClosed).toHaveBeenCalledOnce();
  });

  it.each([
    'path',
    'virtual',
  ])('removes the abort listener when a %s route is destroyed manually', (kind) => {
    const controller = new AbortController();
    const add = vi.spyOn(controller.signal, 'addEventListener');
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const config = { abortSignal: controller.signal };
    const route =
      kind === 'path'
        ? createRoute('/test', config)
        : createVirtualRoute(config);
    const destroy = vi.spyOn(route, 'destroy');

    route.destroy();

    const listener = add.mock.calls.find(([type]) => type === 'abort')?.[1];
    expect(listener).toBeTypeOf('function');
    expect(remove).toHaveBeenCalledWith('abort', listener);
    controller.abort();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('calls a subclass destroy override when the signal aborts', () => {
    const controller = new AbortController();
    const onDestroy = vi.fn();
    class CustomRoute extends Route<'/test'> {
      destroy() {
        onDestroy();
        super.destroy();
      }
    }
    new CustomRoute('/test', { abortSignal: controller.signal });

    controller.abort();

    expect(onDestroy).toHaveBeenCalledOnce();
  });

  it('destroys the route if the signal is aborted during its initial open', async () => {
    history.replace('/test', null);
    const controller = new AbortController();
    const afterOpen = vi.fn(() => controller.abort());
    const route = createRoute('/test', {
      abortSignal: controller.signal,
      afterOpen,
    });

    expect(afterOpen).toHaveBeenCalledOnce();
    expect(route.isOpened).toBe(false);
    history.push('/other');
    await route.open();
    expect(history.location.pathname).toBe('/other');
    expect(afterOpen).toHaveBeenCalledOnce();
  });

  it('does not call beforeOpen if an opening observer aborts the route', async () => {
    const controller = new AbortController();
    const beforeOpen = vi.fn();
    const route = createRoute('/test', {
      abortSignal: controller.signal,
      beforeOpen,
    });
    onTestFinished(
      when(
        () => route.isOpening,
        () => controller.abort(),
      ),
    );

    await route.open();

    expect(beforeOpen).not.toHaveBeenCalled();
    expect(route.isOpening).toBe(false);
    expect(history.location.pathname).toBe('/');
  });

  it.each([
    ['afterOpen', 'open-confirmed'],
    ['afterClose', 'closed'],
  ] as const)('skips %s if a path match status observer aborts', async (hook, status) => {
    const controller = new AbortController();
    const lifecycleHook = vi.fn();
    const route = createRoute('/test', {
      abortSignal: controller.signal,
      [hook]: lifecycleHook,
    });
    onTestFinished(() => route.destroy());
    if (hook === 'afterClose') await route.open();

    onTestFinished(
      observe(route, (change) => {
        if (
          change.type === 'update' &&
          change.name === 'status' &&
          change.newValue === status
        ) {
          controller.abort();
        }
      }),
    );
    if (hook === 'afterClose') history.push('/other');
    else await route.open();

    expect(controller.signal.aborted).toBe(true);
    expect(lifecycleHook).not.toHaveBeenCalled();
  });

  it('does not navigate if aborted while beforeOpen is pending', async () => {
    const controller = new AbortController();
    const beforeOpen = Promise.withResolvers<void>();
    const afterOpen = vi.fn();
    const route = createRoute('/test', {
      abortSignal: controller.signal,
      beforeOpen: () => beforeOpen.promise,
      afterOpen,
    });

    const opening = route.open();
    expect(route.isOpening).toBe(true);
    controller.abort();
    beforeOpen.resolve();
    await opening;

    expect(history.location.pathname).toBe('/');
    expect(route.isOpening).toBe(false);
    expect(afterOpen).not.toHaveBeenCalled();
  });

  it('marks an open route as closed on abort without navigating', async () => {
    const controller = new AbortController();
    const route = createRoute('/test', { abortSignal: controller.signal });
    await route.open();
    const onClose = vi.fn();
    onTestFinished(when(() => !route.isOpened, onClose));

    controller.abort();

    expect(route.isOpened).toBe(false);
    expect(onClose).toHaveBeenCalledOnce();
    expect(history.location.pathname).toBe('/test');
  });

  it('should return false for isOpened after destroy', async () => {
    const route = new Route('/destroy-check');

    await route.open();

    expect(route.isOpened).toBe(true);

    route.destroy();

    expect(route.isOpened).toBe(false);
  });

  it('invalidates isOpening when destroyed before opening is confirmed', () => {
    const route = createRoute('/test');
    onTestFinished(() => route.destroy());
    onTestFinished(reaction(() => route.isOpening, vi.fn()));

    runInAction(() => {
      history.push('/test');
      expect(route.isOpening).toBe(true);
      route.destroy();
    });

    expect(route.isOpening).toBe(false);
  });

  it('matchPath should parse explicit path argument', () => {
    const route = new Route('/users/:id');

    const result = route.matchPath('/users/42');

    expect(result).toEqual({
      path: '/users/42',
      params: {
        id: '42',
      },
    });
  });

  it('validates a route pattern even when the pathname is too short', () => {
    const route = createRoute('/long/:x:y', {
      abortSignal: AbortSignal.abort(),
    });
    expect(() => route.matchPath('/')).toThrow('Missing text before "y"');
  });

  it('should navigate on the same route with actual path params', async () => {
    const route = new Route('/fruits/:id');

    history.push('/fruits/123');
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(route.path).toBe('/fruits/123');
    expect(route.params).toEqual({
      id: '123',
    });

    history.push('/fruits/543');

    expect(route.isOpened).toBe(true);
    expect(route.path).toBe('/fruits/543');
    expect(route.params).toEqual({
      id: '543',
    });

    route.open({ id: '888' });

    expect(route.isOpened).toBe(true);
    expect(route.path).toBe('/fruits/888');
    expect(route.params).toEqual({
      id: '888',
    });
  });

  it('afterUpdate should fire when open() is called while route is already open', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterOpen: afterOpenFn,
      afterUpdate: afterUpdateFn,
    });

    await route.open({ id: '1' });

    expect(route.isOpened).toBe(true);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(0);

    await route.open({ id: '2' });

    expect(route.isOpened).toBe(true);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledWith(
      expect.objectContaining({ params: { id: '2' } }),
      route,
    );
  });

  it('afterUpdate should fire when path params change via browser navigation while route is open', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterOpen: afterOpenFn,
      afterUpdate: afterUpdateFn,
    });

    history.push('/users/1');
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(0);

    history.push('/users/2');
    await when(() => afterUpdateFn.mock.calls.length > 0);

    expect(route.isOpened).toBe(true);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledWith(
      expect.objectContaining({ params: { id: '2' } }),
      route,
    );
  });

  it('afterUpdate should fire when query params change while route is open', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterOpen: afterOpenFn,
      afterUpdate: afterUpdateFn,
    });

    await route.open({ id: '1' });
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(0);

    route.query.update({ tab: 'profile' });
    await when(() => afterUpdateFn.mock.calls.length > 0);

    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(1);
  });

  it.each([
    'path',
    'virtual',
  ])('skips afterUpdate for a %s route when an earlier abort listener changes the query', async (kind) => {
    const controller = new AbortController();
    const query = routeConfig.get().queryParams;
    controller.signal.addEventListener('abort', () =>
      query.update({ tab: 'profile' }),
    );
    const afterUpdate = vi.fn();
    const config = { abortSignal: controller.signal, afterUpdate };
    const route =
      kind === 'path'
        ? createRoute('/test', config)
        : createVirtualRoute(config);
    await route.open();

    controller.abort();

    expect(query.data).toEqual({ tab: 'profile' });
    expect(afterUpdate).not.toHaveBeenCalled();
  });

  it('afterUpdate should NOT fire when route is closed', async () => {
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterUpdate: afterUpdateFn,
    });

    history.push('/other');
    await when(() => !route.isOpened);

    expect(route.isOpened).toBe(false);
    expect(afterUpdateFn).toBeCalledTimes(0);
  });

  it('update() should be a no-op when route is not open', async () => {
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterUpdate: afterUpdateFn,
    });

    history.push('/other');
    await when(() => !route.isOpened);

    expect(route.isOpened).toBe(false);

    await route.update({ id: '1' });

    expect(route.isOpened).toBe(false);
    expect(afterUpdateFn).toBeCalledTimes(0);
  });

  it('update() should work like open with replace: true default', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterOpen: afterOpenFn,
      afterUpdate: afterUpdateFn,
    });

    await route.open({ id: '1' });
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(afterOpenFn).toBeCalledTimes(1);
    history.resetMock();

    await route.update({ id: '2' });

    expect(route.isOpened).toBe(true);
    expect(history.replace).toBeCalledWith('/users/2', null);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(1);
  });

  it('update() should default mergeQuery: true when no query params are provided', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' }, { query: { tab: 'profile', page: '1' } });
    await when(() => route.isOpened);

    expect(route.query.data).toStrictEqual({ tab: 'profile', page: '1' });
    history.resetMock();

    await route.update({ id: '2' });

    expect(history.replace).toBeCalledWith('/users/2?tab=profile&page=1', null);
    expect(route.query.data).toStrictEqual({ tab: 'profile', page: '1' });
  });

  it('update() should preserve existing query via default mergeQuery: true with object navigateParams', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' }, { query: { tab: 'profile' } });
    await when(() => route.isOpened);

    expect(route.query.data).toStrictEqual({ tab: 'profile' });
    history.resetMock();

    await route.update({ id: '2' }, { replace: false });

    expect(history.push).toBeCalledWith('/users/2?tab=profile', null);
    expect(route.query.data).toStrictEqual({ tab: 'profile' });
  });

  it('update() should not default mergeQuery: true when query params are explicitly provided', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' }, { query: { tab: 'profile', page: '1' } });
    await when(() => route.isOpened);

    expect(route.query.data).toStrictEqual({ tab: 'profile', page: '1' });
    history.resetMock();

    await route.update({ id: '2' }, { query: { tab: 'settings' } });

    expect(history.replace).toBeCalledWith('/users/2?tab=settings', null);
    expect(route.query.data).toStrictEqual({ tab: 'settings' });
  });

  it('update() should allow explicit mergeQuery: false override when query is provided', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' }, { query: { tab: 'profile', page: '1' } });
    await when(() => route.isOpened);

    expect(route.query.data).toStrictEqual({ tab: 'profile', page: '1' });
    history.resetMock();

    await route.update(
      { id: '2' },
      { query: { tab: 'settings' }, mergeQuery: false },
    );

    expect(history.replace).toBeCalledWith('/users/2?tab=settings', null);
    expect(route.query.data).toStrictEqual({ tab: 'settings' });
  });

  it('update() should allow explicit mergeQuery: false override without query', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' }, { query: { tab: 'profile' } });
    await when(() => route.isOpened);

    expect(route.query.data).toStrictEqual({ tab: 'profile' });
    history.resetMock();

    await route.update({ id: '2' }, { mergeQuery: false });

    expect(history.replace).toBeCalledWith('/users/2', null);
    expect(route.query.data).toStrictEqual({});
  });

  it('update() should not cause isOpened/isOpening to flicker', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' });
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);

    const isOpenedValues: boolean[] = [];
    const isOpeningValues: boolean[] = [];

    const dispose = reaction(
      () => [route.isOpened, route.isOpening] as const,
      ([isOpened, isOpening]) => {
        isOpenedValues.push(isOpened);
        isOpeningValues.push(isOpening);
      },
    );

    await route.update({ id: '2' });
    await when(() => !route.isOpening);

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);
    expect(isOpenedValues).toEqual([]);
    expect(isOpeningValues).toEqual([]);

    dispose();
  });

  it('update() should allow explicit replace: false override', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' });
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    history.resetMock();

    await route.update({ id: '2' }, { replace: false });

    expect(route.isOpened).toBe(true);
    expect(history.push).toBeCalledWith('/users/2', null);
  });

  it('update() should call afterUpdate, not afterOpen', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterOpen: afterOpenFn,
      afterUpdate: afterUpdateFn,
    });

    await route.open({ id: '1' });
    await when(() => route.isOpened);

    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(0);

    await route.update({ id: '2' });

    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(1);
  });

  it('afterUpdate should not double-fire when open() is called while already open', async () => {
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterUpdate: afterUpdateFn,
    });

    await route.open({ id: '1' });
    await when(() => route.isOpened);

    expect(afterUpdateFn).toBeCalledTimes(0);

    await route.open({ id: '2' });
    await when(() => afterUpdateFn.mock.calls.length > 0);

    expect(afterUpdateFn).toBeCalledTimes(1);
  });

  it('afterUpdate should not double-fire when update() is called', async () => {
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterUpdate: afterUpdateFn,
    });

    await route.open({ id: '1' });
    await when(() => route.isOpened);

    expect(afterUpdateFn).toBeCalledTimes(0);

    await route.update({ id: '2' });
    await when(() => afterUpdateFn.mock.calls.length > 0);

    expect(afterUpdateFn).toBeCalledTimes(1);
  });

  it('afterOpen should only fire on initial open, afterUpdate on subsequent changes', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new Route('/users/:id', {
      afterOpen: afterOpenFn,
      afterUpdate: afterUpdateFn,
    });

    // Initial open
    await route.open({ id: '1' });
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(0);

    // Update via open()
    await route.open({ id: '2' });
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(1);

    // Update via update()
    await route.update({ id: '3' });
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(2);

    // Close and re-open
    history.push('/other');
    await when(() => !route.isOpened);
    expect(route.isOpened).toBe(false);

    await route.open({ id: '4' });
    expect(afterOpenFn).toBeCalledTimes(2);
    expect(afterUpdateFn).toBeCalledTimes(2);
  });

  it('update(null, { query }) should update only query params on route with required path params', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' }, { query: { tab: 'profile' } });
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(route.query.data).toStrictEqual({ tab: 'profile' });
    history.resetMock();

    await route.update(null, { query: { tab: 'settings', page: '2' } });

    expect(history.replace).toBeCalledWith(
      '/users/1?tab=settings&page=2',
      null,
    );
    expect(route.params).toEqual({ id: '1' });
    expect(route.query.data).toStrictEqual({ tab: 'settings', page: '2' });
  });

  it('update(undefined, { query }) should update only query params on route with required path params', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '42' }, { query: { sort: 'asc' } });
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    history.resetMock();

    await route.update(undefined, { query: { sort: 'desc' } });

    expect(history.replace).toBeCalledWith('/users/42?sort=desc', null);
    expect(route.params).toEqual({ id: '42' });
  });

  it('update(null, { query }) should update only query params on route without required path params', async () => {
    const route = new Route('/settings');

    await route.open(null, { query: { theme: 'dark' } });
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    history.resetMock();

    await route.update(null, { query: { theme: 'light', lang: 'en' } });

    expect(history.replace).toBeCalledWith(
      '/settings?theme=light&lang=en',
      null,
    );
    expect(route.query.data).toStrictEqual({ theme: 'light', lang: 'en' });
  });

  it('update(null, { query, mergeQuery: true }) should merge query params while preserving path params', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '5' }, { query: { tab: 'profile', page: '1' } });
    await when(() => route.isOpened);

    expect(route.query.data).toStrictEqual({ tab: 'profile', page: '1' });
    history.resetMock();

    await route.update(null, { query: { tab: 'settings' }, mergeQuery: true });

    expect(history.replace).toBeCalledWith(
      '/users/5?tab=settings&page=1',
      null,
    );
    expect(route.params).toEqual({ id: '5' });
    expect(route.query.data).toStrictEqual({ tab: 'settings', page: '1' });
  });

  it('update() with no args should be a no-op on an open route', async () => {
    const route = new Route('/users/:id');

    await route.open({ id: '1' }, { query: { tab: 'profile' } });
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    history.resetMock();

    await route.update();

    expect(history.replace).toBeCalledWith('/users/1?tab=profile', null);
    expect(route.params).toEqual({ id: '1' });
    expect(route.query.data).toStrictEqual({ tab: 'profile' });
  });

  it('matchPath should return null when path does not match baseUrl', () => {
    const route = new Route('/users/:id', {
      baseUrl: '/app',
    });

    const result = route.matchPath('/users/42');

    expect(result).toBeNull();
  });

  it('matchPath should use hash value for hash routes when path is omitted', () => {
    const route = new Route('/hash-route/:id', {
      hash: true,
    });

    history.push('#/hash-route/99');

    const result = route.matchPath();

    expect(result).toEqual({
      path: '/hash-route/99',
      params: {
        id: '99',
      },
    });
  });

  it('should handle complex nested route hierarchy', async () => {
    const parent = new Route('/admin');
    const child1 = parent.extend('/users');
    const child2 = parent.extend('/settings');
    const grandchild = child1.extend('/profile/:id');

    await parent.open();
    expect(parent.isOpened).toBe(true);
    expect(child1.isOpened).toBe(false);
    expect(child2.isOpened).toBe(false);
    expect(grandchild.isOpened).toBe(false);

    await child1.open();
    expect(parent.isOpened).toBe(true);
    expect(child1.isOpened).toBe(true);
    expect(child2.isOpened).toBe(false);
    expect(grandchild.isOpened).toBe(false);

    await grandchild.open({ id: '123' });
    expect(parent.isOpened).toBe(true);
    expect(child1.isOpened).toBe(true);
    expect(child2.isOpened).toBe(false);
    expect(grandchild.isOpened).toBe(true);
  });

  it('should properly merge query parameters with different scenarios', async () => {
    const route = new Route('/test');

    await route.open(null, { query: { a: 1, b: 2 } });

    expect(history.locationUrl).toBe('/test?a=1&b=2');

    await route.open(null, {
      query: { c: 3 },
      mergeQuery: true,
    });
    expect(history.locationUrl).toBe('/test?a=1&b=2&c=3');

    await route.open(null, {
      query: { d: 4 },
      mergeQuery: false,
    });
    expect(history.locationUrl).toBe('/test?d=4');
  });

  it('should skip reflect opening state because route do not have any async ops', async () => {
    const route = new Route('/test');

    expect(route.isOpening).toBe(false);

    const openPromise = route.open();

    expect(route.isOpening).toBe(false);
    // because route do not have any async ops
    expect(route.isOpened).toBe(true);

    await openPromise;

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(true);
  });

  it('should reflect opening state because route have any async ops', async () => {
    const route = new Route('/test', {
      beforeOpen: async () => {},
    });

    expect(route.isOpening).toBe(false);

    const openPromise = route.open();

    expect(route.isOpening).toBe(true);
    expect(route.isOpened).toBe(false);

    await openPromise;

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(true);
  });

  it('should correctly identify opened children in complex hierarchy', async () => {
    const parent = new Route('/admin');
    const child1 = parent.extend('/users');
    const child2 = parent.extend('/settings');
    const grandchild1 = child1.extend('/profile');

    expect(parent.hasOpenedChildren).toBe(false);
    expect(child1.hasOpenedChildren).toBe(false);
    expect(child2.hasOpenedChildren).toBe(false);

    await parent.open();

    await child1.open();
    expect(parent.hasOpenedChildren).toBe(true);

    await grandchild1.open();
    expect(parent.hasOpenedChildren).toBe(true);
    expect(child1.hasOpenedChildren).toBe(true);
  });

  it('should correctly transform params with custom params function', async () => {
    const route = new Route('/test/:id', {
      params: (parsedParams) => {
        return {
          transformedId: parseInt(parsedParams.id, 10) * 2,
          originalId: parsedParams.id,
        };
      },
    });

    await route.open({ id: '5' });

    expect(route.params).toEqual({
      transformedId: 10,
      originalId: '5',
    });
  });

  it('should correctly return current path for different route configurations', async () => {
    const regularRoute = new Route('/test/:id');
    await regularRoute.open({ id: '123' });
    expect(regularRoute.path).toBe('/test/123');
    expect(regularRoute.absolutePath).toBe('/test/123');

    const hashRoute = new Route('/hash', { hash: true });
    history.push('#/hash');
    expect(hashRoute.path).toBe('/hash');
    expect(hashRoute.absolutePath).toBe('/hash');

    const baseUrlRoute = new Route('/path', { baseUrl: '/app' });
    history.push('/app/path');
    expect(baseUrlRoute.path).toBe('/path');
    expect(baseUrlRoute.absolutePath).toBe('/app/path');
  });

  it('should correctly generate URLs with various parameter combinations', async () => {
    const route = new Route('/test/:id/:name');

    const url1 = route.createUrl({ id: '123', name: 'john' });
    expect(url1).toBe('/test/123/john');

    const url2 = route.createUrl(
      { id: '123', name: 'john' },
      { filter: 'active' },
    );
    expect(url2).toBe('/test/123/john?filter=active');

    const url3 = route.createUrl(
      { id: '123', name: 'john' },
      { filter: 'active' },
      true,
    );
    expect(url3).toBe('/test/123/john?filter=active');
  });

  it('should respect global mergeQuery setting of true', async () => {
    routeConfig.update({
      mergeQuery: true,
    });

    const route = new Route('/test');

    await route.open(null, { query: { a: 1, b: 2 } });
    expect(history.location.pathname).toBe('/test');
    expect(history.location.search).toBe('?a=1&b=2');

    await route.open(null, { query: { c: 3 } });
    expect(history.location.search).toBe('?a=1&b=2&c=3');

    routeConfig.update({
      mergeQuery: false,
    });
  });

  it('should handle baseUrl that ends with slash correctly', async () => {
    const route = new Route('/test', { baseUrl: '/app/' });

    await route.open();
    expect(history.push).toHaveBeenCalledWith('/app/test', null);
  });

  it.skip('protected route (by checkOpened)', async () => {
    vi.useFakeTimers();

    await vi.runAllTimersAsync();

    const protectBox = observable.box(false);

    const route = createRoute('/foo/bar', {
      checkOpened: () => protectBox.get(),
    });

    history.push('/foo/bar');

    await vi.runAllTimersAsync();

    expect(history.locationUrl).toBe('/foo/bar');
    expect(route.isOpened).toBe(false);

    protectBox.set(true);

    expect(history.locationUrl).toBe('/foo/bar');
    expect(route.isOpened).toBe(true);

    vi.useRealTimers();
  });

  it.skip('protected route (by beforeOpen)', async () => {
    vi.useFakeTimers();

    await vi.runAllTimersAsync();

    const protectBox = observable.box(false);

    const route = createRoute('/foo/bar', {
      beforeOpen: () => protectBox.get(),
    });

    history.push('/foo/bar');

    await vi.runAllTimersAsync();

    expect(history.locationUrl).toBe('/foo/bar');
    expect(route.isOpened).toBe(false);

    protectBox.set(true);

    expect(history.locationUrl).toBe('/foo/bar');
    // because beforeOpen returns false
    // and it calls once
    expect(route.isOpened).toBe(false);

    vi.useRealTimers();
  });

  it('protected route: redirect to /login when user is not authorized (sync)', async () => {
    const isAuthorized = observable.box(false);

    const loginRoute = createRoute('/login');
    const dashboardRoute = createRoute('/dashboard', {
      beforeOpen: () => {
        if (!isAuthorized.get()) {
          return {
            url: '/login',
            replace: true,
          };
        }
      },
    });

    // User is not authorized → navigating to /dashboard redirects to /login
    history.push('/dashboard');

    await when(() => loginRoute.isOpened);

    expect(dashboardRoute.isOpened).toBe(false);
    expect(loginRoute.isOpened).toBe(true);
    expect(history.location.pathname).toBe('/login');

    // After authorization, user can open /dashboard
    isAuthorized.set(true);

    history.push('/dashboard');

    await when(() => dashboardRoute.isOpened);
    expect(dashboardRoute.isOpened).toBe(true);
    expect(history.location.pathname).toBe('/dashboard');
  });

  it('protected route: redirect to /login after async authorization check', async () => {
    const loginRoute = createRoute('/login');
    const dashboardRoute = createRoute('/dashboard', {
      beforeOpen: async () => {
        await sleep(10);
        const isAuthorized = false;

        if (!isAuthorized) {
          return {
            url: '/login',
            replace: true,
          };
        }
      },
    });
    onTestFinished(() => dashboardRoute.destroy());

    history.push('/dashboard');

    // While async check is in flight
    expect(dashboardRoute.isOpening).toBe(true);
    expect(dashboardRoute.isOpened).toBe(false);

    // After async check resolves → redirect to /login
    await when(() => loginRoute.isOpened);
    expect(dashboardRoute.isOpened).toBe(false);
    expect(loginRoute.isOpened).toBe(true);
    expect(history.location.pathname).toBe('/login');
  });

  it('beforeOpen: auto-fill params from query — mutation works accidentally via shared reference (path-based open)', async () => {
    const beforeOpenFn = vi.fn((trx) => {
      if (
        trx.params &&
        trx.query?.tab &&
        (!trx.params.tab || trx.params.tab !== trx.query.tab)
      ) {
        trx.params.tab = trx.query.tab;
      }
      return trx;
    });

    const route = new Route('/service{/:tab}', {
      beforeOpen: beforeOpenFn,
    });

    // Navigate via history with tab in query but not in path
    history.push('/service?tab=settings');

    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(beforeOpenFn).toHaveBeenCalledTimes(1);

    const trx = beforeOpenFn.mock.calls[0]![0];
    expect(trx.query).toEqual({ tab: 'settings' });

    // trx.params shares the SAME reference as parsedPathData.params
    // (checkPathMatch sets: trx.params = this.parsedPathData!.params)
    // so mutation of trx.params also mutates parsedPathData.params
    expect(trx.params).toEqual({ tab: 'settings' });

    // route.params reads from parsedPathData.params — same object, mutation "works"
    // BUT this is accidental: relies on shared object reference, not intentional design
    expect(route.params).toEqual({ tab: 'settings' });

    // Changing the path params rebuilds the URL and preserves the query.
    expect(history.location.pathname).toBe('/service/settings');
    expect(history.location.search).toBe('?tab=settings');
  });

  it('beforeOpen: auto-fill params from query — mutation does NOT work for manual open (separate object)', async () => {
    const beforeOpenFn = vi.fn((trx) => {
      if (
        trx.params &&
        trx.query?.tab &&
        (!trx.params.tab || trx.params.tab !== trx.query.tab)
      ) {
        trx.params.tab = trx.query.tab;
      }
      return trx;
    });

    const route = new Route('/service', {
      beforeOpen: beforeOpenFn,
    });

    // Manual open: trx.params is a NEW object, not shared with parsedPathData.params
    await route.open({}, { query: { tab: 'settings' } });

    expect(route.isOpened).toBe(true);
    expect(beforeOpenFn).toHaveBeenCalledTimes(1);

    const trx = beforeOpenFn.mock.calls[0]![0];
    expect(trx.params).toEqual({ tab: 'settings' }); // mutation happened on trx object

    // route.params reads from parsedPathData.params — DIFFERENT object from trx.params
    // mutation of trx.params has no effect on route.params
    expect(route.params).toEqual({});
  });

  it('beforeOpen: auto-fill params from query — condition fails when trx.params is undefined', async () => {
    const beforeOpenFn = vi.fn((trx) => {
      if (
        trx.params &&
        trx.query?.tab &&
        (!trx.params.tab || trx.params.tab !== trx.query.tab)
      ) {
        trx.params.tab = trx.query.tab;
      }
      return trx;
    });

    const route = new Route('/service', {
      beforeOpen: beforeOpenFn,
    });

    // route.open(undefined, ...) → trx.params is undefined
    // condition `trx.params &&` fails immediately — no auto-fill happens
    await route.open(undefined, { query: { tab: 'settings' } });

    expect(route.isOpened).toBe(true);
    expect(beforeOpenFn).toHaveBeenCalledTimes(1);

    const trx = beforeOpenFn.mock.calls[0]![0];
    expect(trx.params).toBe(undefined); // no mutation happened
    expect(route.params).toEqual({}); // empty, no tab
  });

  it('beforeOpen: redirect to correct URL with tab in path (works correctly)', async () => {
    const route = new Route('/service{/:tab}', {
      beforeOpen: (trx) => {
        if (
          trx.params &&
          trx.query?.tab &&
          (!trx.params.tab || trx.params.tab !== trx.query.tab)
        ) {
          return {
            url: `/service/${trx.query.tab}`,
            replace: true,
          };
        }
      },
    });

    // Navigate with tab in query but not in path → beforeOpen redirects to URL with tab in path
    history.push('/service?tab=settings');

    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ tab: 'settings' });
    expect(history.location.pathname).toBe('/service/settings');
  });

  describe('isPathMatched', () => {
    it('should be true when URL exactly matches route path', () => {
      const route = new Route('/users');

      history.push('/users');

      expect(route.isPathMatched).toBe(true);
    });

    it('should be true when URL is a child of route path (prefix match)', () => {
      const route = new Route('/users');

      history.push('/users/123');

      expect(route.isPathMatched).toBe(true);
    });

    it('should be true when URL is a deep child of route path', () => {
      const route = new Route('/users');

      history.push('/users/123/settings/profile');

      expect(route.isPathMatched).toBe(true);
    });

    it('should be false when URL does not match route path', () => {
      const route = new Route('/users');

      history.push('/posts');

      expect(route.isPathMatched).toBe(false);
    });

    it('should be false for partial segment match (/test vs /testing)', () => {
      const route = new Route('/test');

      history.push('/testing');

      expect(route.isPathMatched).toBe(false);
    });

    it('should use prefix matching even when route has exact: true', () => {
      const route = new Route('/users', { exact: true });

      history.push('/users/123');

      expect(route.isPathMatched).toBe(true);
      expect(route.isOpened).toBe(false);
    });

    it('should work with dynamic path params', () => {
      const route = new Route('/users/:userId');

      history.push('/users/42');

      expect(route.isPathMatched).toBe(true);
    });

    it('should be true for dynamic route when URL goes deeper', () => {
      const route = new Route('/users/:userId');

      history.push('/users/42/posts');

      expect(route.isPathMatched).toBe(true);
    });

    it('should work with hash routes', () => {
      const route = new Route('/panel', { hash: true });

      history.push('#/panel');

      expect(route.isPathMatched).toBe(true);

      history.push('#/panel/settings');

      expect(route.isPathMatched).toBe(true);
    });

    it('should respect baseUrl', () => {
      const route = new Route('/users', { baseUrl: '/app' });

      history.push('/app/users');

      expect(route.isPathMatched).toBe(true);

      history.push('/app/users/123');

      expect(route.isPathMatched).toBe(true);

      history.push('/users');

      expect(route.isPathMatched).toBe(false);
    });

    it('should match root route', () => {
      const route = new Route('/');

      history.push('/');

      expect(route.isPathMatched).toBe(true);

      history.push('/anything');

      expect(route.isPathMatched).toBe(true);
    });

    it('should be reactive (update when URL changes)', () => {
      const route = new Route('/users');

      history.push('/users');
      expect(route.isPathMatched).toBe(true);

      history.push('/posts');
      expect(route.isPathMatched).toBe(false);

      history.push('/users/123');
      expect(route.isPathMatched).toBe(true);
    });
  });
});
