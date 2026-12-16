import {
  createBrowserHistory,
  createMemoryHistory,
  createQueryParams,
} from 'mobx-location-history';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeConfig } from './config.js';

vi.mock(import('mobx-location-history'), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createBrowserHistory: vi.fn(actual.createBrowserHistory),
    createQueryParams: vi.fn(actual.createQueryParams),
  };
});

describe('routeConfig', () => {
  beforeEach(() => vi.clearAllMocks());

  afterEach(() => {
    routeConfig.unset();
  });

  it('should be defined', () => {
    expect(routeConfig.get()).toBeDefined();
  });

  it('should create browser history + query params one time', () => {
    routeConfig.get();
    routeConfig.get();
    routeConfig.get();
    expect(createBrowserHistory).toBeCalledTimes(1);
    expect(createQueryParams).toBeCalledTimes(1);
  });

  it('should return the same instance', () => {
    const first = routeConfig.get();
    const second = routeConfig.get();
    expect(first).toBe(second);
  });

  it('should reset', () => {
    const first = routeConfig.get();
    routeConfig.unset();
    const second = routeConfig.get();
    expect(first).not.toBe(second);
  });

  it('should update', () => {
    const firstHistory = routeConfig.get().history;
    const superHistory = createMemoryHistory();
    routeConfig.update({ history: superHistory });
    const secondHistory = routeConfig.get().history;
    expect(firstHistory).not.toBe(secondHistory);
  });
});
