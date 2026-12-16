import { autorun, runInAction, when } from 'mobx';
import { createMemoryHistory, createQueryParams } from 'mobx-location-history';
import { expect, it, onTestFinished, vi } from 'vitest';
import { groupRoutes } from '../../route-group/route-group.js';
import { createRoute, Route } from '../route.js';
import type { NavigationTrx } from '../route.types.js';

function setup(url = '/') {
  const history = createMemoryHistory({ initialEntries: [url] });
  const queryParams = createQueryParams({ history });
  onTestFinished(() => {
    queryParams.destroy();
    history.destroy();
  });
  return { history, queryParams };
}

it('preserves production diagnostics and the configured fallback', ({
  signal,
}) => {
  vi.stubEnv('NODE_ENV', 'production');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  onTestFinished(() => {
    vi.unstubAllEnvs();
    warn.mockRestore();
    error.mockRestore();
  });
  const route = createRoute('/p/:id', {
    ...setup(),
    abortSignal: signal,
    fallbackPath: '/missing',
  });
  expect(route.createUrl({ id: null })).toBe('/missing');
  expect(error).toHaveBeenCalledWith(
    'minified error #1;see mobx-route docs',
    expect.any(Error),
  );
  groupRoutes({ route }).open();
  expect(warn).toHaveBeenCalledWith('minified warning #1;see mobx-route docs');
});

it('preserves positional options, explicit undefined and omitted query defaults', async ({
  signal,
}) => {
  const config = setup('/users/42?tab=a');
  const { history } = config;
  const route = createRoute('/users/:id', { ...config, abortSignal: signal });
  const location = () => [history.index, history.createHref(history.location)];

  await route.update();
  expect(location()).toEqual([0, '/users/42?tab=a']);
  await route.update(null, false);
  expect(location()).toEqual([1, '/users/42?tab=a']);
  await route.update({ id: 43 }, true, undefined);
  expect(location()).toEqual([1, '/users/43?tab=a']);
  await route.update(null, undefined);
  expect(location()).toEqual([2, '/users/43']);
  await route.update(null, undefined, { tab: 'b' });
  expect(location()).toEqual([3, '/users/43?tab=b']);
  await route.update(undefined, { query: undefined });
  expect(location()).toEqual([3, '/users/43']);
  await route.open({ id: 44 }, true, { tab: 'c' });
  expect(location()).toEqual([3, '/users/44?tab=c']);
  await route.open('/users/45?tab=d', false, { tab: 'ignored' });
  expect(location()).toEqual([4, '/users/45?tab=d']);
  await route.update('/users/46', { state: 'profile' });
  expect(location()).toEqual([4, '/users/46']);
  expect(history.location.state).toBe('profile');
});

it('reads replace and state before calling the URL builder', async ({
  signal,
}) => {
  const config = setup();
  const options = { replace: true, state: 'original' };
  const route = createRoute('/page', {
    ...config,
    abortSignal: signal,
    createUrl(input) {
      options.replace = false;
      options.state = 'changed';
      return input;
    },
  });
  await route.open(null, options);
  expect(config.history.index).toBe(0);
  expect(config.history.location.state).toBe('original');
});

it('keeps the update hook sequence when a string URL leaves the route', async ({
  signal,
}) => {
  const config = setup('/page');
  const afterOpen = vi.fn();
  const afterUpdate = vi.fn();
  const route = createRoute('/page', {
    ...config,
    abortSignal: signal,
    afterOpen,
    afterUpdate,
  });
  expect(afterOpen).toHaveBeenCalledOnce();
  await route.open('/other');
  config.history.back();
  expect(route.isOpened).toBe(true);
  expect(afterOpen).toHaveBeenCalledOnce();
  expect(afterUpdate).not.toHaveBeenCalled();
});

it('distinguishes explicit URL options from the route merge default', ({
  signal,
}) => {
  const config = setup('/?sort=asc');
  const route = createRoute('/docs/*path', {
    ...config,
    abortSignal: signal,
    mergeQuery: true,
    baseUrl: '/app/',
  });
  const params = { path: [1, true, 'a b'] };
  const path = '/app/docs/1/true/a%20b';
  expect(route.createUrl(params, { page: 2 })).toBe(`${path}?sort=asc&page=2`);
  expect(route.createUrl(params, null, false)).toBe(path);
  expect(route.createUrl(params, {}, {})).toBe(path);
  expect(route.createUrl(params, {}, true)).toBe(`${path}?sort=asc`);
  expect(
    route.createUrl(params, {}, { mergeQuery: true, omitQuery: true }),
  ).toBe(path);
});

it('honors matchOptions.end over exact and prefix matching', ({ signal }) => {
  const config = setup('/app/docs/1/details');
  const route = createRoute('/docs/:id', {
    ...config,
    abortSignal: signal,
    baseUrl: '/app/',
    matchOptions: { end: true },
  });
  expect(route.isPathMatched).toBe(false);
  expect(route.isOpened).toBe(false);
  expect(route.matchPath('/app/docs/2')?.params).toEqual({ id: '2' });
});

it('keeps protected overrides and hook order on manual and matched navigation', async ({
  signal,
}) => {
  const events: string[] = [];
  class Page extends Route<'/page'> {
    protected override confirmOpening(trx: NavigationTrx) {
      events.push(trx.preferSkipHistoryUpdate ? 'match' : 'manual');
      return super.confirmOpening(trx);
    }
    protected override confirmClosing() {
      events.push('closing');
      return super.confirmClosing();
    }
  }
  const config = setup();
  const route = new Page('/page', {
    ...config,
    abortSignal: signal,
    beforeOpen() {
      events.push('guard');
    },
    afterOpen() {
      events.push('opened');
    },
    afterUpdate() {
      events.push('updated');
    },
    afterClose() {
      events.push('closed');
    },
  });
  const open = vi.spyOn(route, 'open');
  onTestFinished(
    autorun(() => {
      events.push(
        route.isOpened ? 'active' : route.isOpening ? 'opening' : 'inactive',
      );
    }),
  );
  await route.open();
  expect(events.splice(0)).toEqual([
    'inactive',
    'manual',
    'opening',
    'guard',
    'opened',
    'active',
  ]);
  await route.update(null, { query: { page: 2 } });
  expect(open).toHaveBeenCalledTimes(2);
  expect(events.splice(0)).toEqual(['manual', 'guard', 'updated']);
  config.history.push('/next');
  expect(events.splice(0)).toEqual(['closing', 'closed', 'inactive']);
  config.history.back();
  await when(() => route.isOpened);
  expect(events).toEqual(['match', 'guard', 'opening', 'active', 'opened']);
});

it('keeps a pending history match when a subclass declines manual navigation', async ({
  signal,
}) => {
  class Page extends Route<'/page'> {
    protected override async confirmOpening(trx: NavigationTrx) {
      if (trx.preferSkipHistoryUpdate) return super.confirmOpening(trx);
    }
  }
  const pending = Promise.withResolvers<boolean>();
  const route = new Page('/page', {
    ...setup('/page'),
    abortSignal: signal,
    beforeOpen: () => pending.promise,
  });
  await route.open();
  expect(route.isOpening).toBe(true);
  pending.resolve(true);
  await pending.promise;
  expect(route.isOpened).toBe(true);
});

it('reports an update when a subclass reopens a route it kept alive', async ({
  signal,
}) => {
  class Page extends Route<'/page'> {
    protected override confirmClosing() {
      return false;
    }
    protected override confirmOpening(trx: NavigationTrx) {
      runInAction(() => {
        this.status = 'opening';
      });
      return super.confirmOpening(trx);
    }
  }
  const config = setup('/page');
  const afterUpdate = vi.fn();
  const route = new Page('/page', {
    ...config,
    abortSignal: signal,
    afterUpdate,
  });
  config.history.push('/other');
  await route.open();
  expect(afterUpdate).toHaveBeenCalledOnce();
});

it('does not re-run manual hooks when MobX batches the matching reaction', async ({
  signal,
}) => {
  const afterOpen = vi.fn();
  const afterUpdate = vi.fn();
  const route = createRoute('/page/:id', {
    ...setup(),
    abortSignal: signal,
    afterOpen,
    afterUpdate,
  });
  await runInAction(() => route.open({ id: 1 }));
  await runInAction(() => route.open({ id: 2 }));
  expect(afterOpen).toHaveBeenCalledOnce();
  expect(afterUpdate).toHaveBeenCalledOnce();
});

it('does not guard the same manual navigation twice after a concurrent rejection', async ({
  signal,
}) => {
  const first = Promise.withResolvers<boolean>();
  const second = Promise.withResolvers<boolean>();
  const beforeOpen = vi
    .fn()
    .mockReturnValue(true)
    .mockReturnValueOnce(true)
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const route = createRoute('/page/:id', {
    ...setup('/page/0'),
    abortSignal: signal,
    beforeOpen,
  });
  await when(() => route.isOpened);
  const one = route.open({ id: 1 });
  const two = route.open({ id: 2 });
  second.resolve(false);
  first.resolve(true);
  await Promise.all([one, two]);
  expect(beforeOpen).toHaveBeenCalledTimes(3);
  expect(route.params).toEqual({ id: '1' });
  expect(route.isOpened).toBe(true);
});

it('ignores a pending match after leaving and returning through history', async ({
  signal,
}) => {
  const config = setup('/page');
  const pending = Promise.withResolvers<{ url: string }>();
  const guard = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockReturnValue(true);
  const route = createRoute('/page', {
    ...config,
    abortSignal: signal,
    beforeOpen: guard,
  });
  config.history.push('/next');
  config.history.back();
  await when(() => route.isOpened);
  pending.resolve({ url: '/old' });
  await pending.promise;
  expect(guard).toHaveBeenCalledTimes(2);
  expect(config.history.index).toBe(0);
  expect(config.history.location.pathname).toBe('/page');
  config.history.forward();
  expect(config.history.location.pathname).toBe('/next');
});
