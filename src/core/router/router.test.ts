import { createMemoryHistory, createQueryParams } from 'mobx-location-history';
import { afterEach, expect, it, onTestFinished } from 'vitest';
import { routeConfig } from '../config/index.js';
import { createRouter } from './router.js';

afterEach(() => routeConfig.unset());

function memoryLocation(url: string) {
  const history = createMemoryHistory({ initialEntries: [url] });
  const queryParams = createQueryParams({ history });
  onTestFinished(() => {
    queryParams.destroy();
    history.destroy();
  });
  return { history, queryParams };
}

it.each([
  [false, undefined, '/next?page=2'],
  [false, true, '/next?lang=en&page=2'],
  [true, false, '/next?page=2'],
  [true, undefined, '/next?lang=en&page=2'],
] as const)('navigates with mergeQuery %s (override %s)', (globalMerge, mergeQuery, url) => {
  const { history, queryParams } = memoryLocation('/initial?lang=en&page=1');
  routeConfig.set({ history, queryParams, mergeQuery: globalMerge });
  const router = createRouter({ routes: {} });

  router.navigate('/next', {
    query: { page: 2 },
    mergeQuery,
    state: { from: 'start' },
  });
  expect(history.index).toBe(1);
  expect(history.createHref(router.location)).toBe(url);
  expect(router.location.state).toEqual({ from: 'start' });
});

it('replaces using the supplied history and query source', () => {
  routeConfig.set(memoryLocation('/global?lang=de'));
  const { history, queryParams } = memoryLocation('/initial?lang=en');
  const router = createRouter({ routes: [], history, queryParams });

  router.navigate('/next', { replace: true, mergeQuery: true, state: 'next' });
  expect(history.index).toBe(0);
  expect(router.location).toMatchObject({
    pathname: '/next',
    search: '?lang=en',
    state: 'next',
  });
  router.navigate('/end');
  expect(history.createHref(router.location)).toBe('/end');
});
