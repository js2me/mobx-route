/** biome-ignore-all lint/nursery/noFloatingPromises: test assertions are intentionally floating */
import {
  getObserverTree,
  intercept,
  observable,
  observe,
  runInAction,
  when,
} from 'mobx';
import { createBrowserHistory } from 'mobx-location-history';
import {
  afterEach,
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
import { routeConfig } from '../config/config.js';
import { mockHistory } from '../test-utils/mock-history.js';
import { createVirtualRoute, VirtualRoute } from './virtual-route.js';

describe('VirtualRoute', () => {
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

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should open and close route manually', async () => {
    const route = new VirtualRoute<{}>();

    const isOpeningCalledFn = vi.fn();

    when(() => route.isOpening, isOpeningCalledFn);

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);

    await route.open();

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(true);

    route.close();
    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);

    expect(isOpeningCalledFn).toBeCalledTimes(1);
  });

  it('should open route with params and close it', async () => {
    const route = new VirtualRoute<{ id: string }>();

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();

    await route.open({ id: '123' });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ id: '123' });

    await route.close();

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();
  });

  it('should open route when query needed param will changed', async () => {
    const route = new VirtualRoute({
      checkOpened: (it) => it.query.data.id === '123',
    });

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();

    history.replace('/?id=123', null);

    await when(() => history.locationUrl === '/?id=123');

    expect(route.isOpened).toBe(true);
    expect(route.query.data).toEqual({ id: '123' });
  });

  it('route should complete full lyfecicle of open (without checkOpened)', async () => {
    const lifecycle: string[] = [];

    const beforeOpenFn = vi.fn(() => {
      lifecycle.push('beforeOpen');
    });
    const afterOpenFn = vi.fn(() => {
      lifecycle.push('afterOpen');
    });
    const beforeCloseFn = vi.fn(() => {
      lifecycle.push('beforeClose');
    });
    const afterCloseFn = vi.fn(() => {
      lifecycle.push('afterClose');
    });
    const openFn = vi.fn(() => {
      lifecycle.push('open');
    });

    const route = createVirtualRoute({
      beforeOpen: beforeOpenFn,
      afterOpen: afterOpenFn,
      open: openFn,
      afterClose: afterCloseFn,
      beforeClose: beforeCloseFn,
    });

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();
    expect(beforeOpenFn).toBeCalledTimes(0);
    expect(afterOpenFn).toBeCalledTimes(0);
    expect(beforeCloseFn).toBeCalledTimes(0);
    expect(afterCloseFn).toBeCalledTimes(0);
    expect(openFn).toBeCalledTimes(0);

    await route.open();

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual(null);
    expect(beforeOpenFn).toBeCalledTimes(1);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(beforeCloseFn).toBeCalledTimes(0);
    expect(afterCloseFn).toBeCalledTimes(0);
    expect(openFn).toBeCalledTimes(1);

    expect(lifecycle).toEqual(['beforeOpen', 'open', 'afterOpen']);

    await route.close();

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();
    expect(beforeCloseFn).toBeCalledTimes(1);
    expect(afterCloseFn).toBeCalledTimes(1);

    expect(lifecycle).toEqual([
      'beforeOpen',
      'open',
      'afterOpen',
      'beforeClose',
      'afterClose',
    ]);
  });

  it('route should complete full lyfecicle of open (with checkOpened + manual open)', async () => {
    const lifecycleHistory: string[] = [];

    const checkOpenedFn = vi.fn(() => {
      return history.locationUrl.startsWith('/foo');
    });
    const beforeOpenFn = vi.fn(() => {
      lifecycleHistory.push('beforeOpen');
    });
    const afterOpenFn = vi.fn(() => {
      lifecycleHistory.push('afterOpen');
    });
    const beforeCloseFn = vi.fn(() => {
      lifecycleHistory.push('beforeClose');
    });
    const afterCloseFn = vi.fn(() => {
      lifecycleHistory.push('afterClose');
    });
    const openFn = vi.fn(() => {
      lifecycleHistory.push('open');
      history.push('/foo');
    });

    const route = createVirtualRoute({
      checkOpened: checkOpenedFn,
      beforeOpen: beforeOpenFn,
      afterOpen: afterOpenFn,
      open: openFn,
      afterClose: afterCloseFn,
      beforeClose: beforeCloseFn,
    });

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);
    expect(route.params).toBeNull();
    expect(beforeOpenFn).toBeCalledTimes(0);
    expect(afterOpenFn).toBeCalledTimes(0);
    expect(beforeCloseFn).toBeCalledTimes(0);
    expect(afterCloseFn).toBeCalledTimes(0);
    expect(openFn).toBeCalledTimes(0);

    await route.open();

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);
    expect(route.params).toEqual(null);
    expect(beforeOpenFn).toBeCalledTimes(1);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(beforeCloseFn).toBeCalledTimes(0);
    expect(afterCloseFn).toBeCalledTimes(0);
    expect(openFn).toBeCalledTimes(1);

    expect(lifecycleHistory).toEqual(['beforeOpen', 'open', 'afterOpen']);

    expect(checkOpenedFn).toBeCalledTimes(3);

    await route.close();

    expect(route.isOpened).toBe(false);
    expect(beforeCloseFn).toBeCalledTimes(1);
    expect(afterCloseFn).toBeCalledTimes(1);

    expect(lifecycleHistory).toEqual([
      'beforeOpen',
      'open',
      'afterOpen',
      'beforeClose',
      'afterClose',
    ]);
  });

  it('route should complete full lyfecicle of open (with checkOpened + auto open)', async () => {
    const lifecycleHistory: string[] = [];

    const checkOpenedFn = vi.fn(() => {
      return history.locationUrl.startsWith('/foo');
    });
    const beforeOpenFn = vi.fn(() => {
      lifecycleHistory.push('beforeOpen');
    });
    const afterOpenFn = vi.fn(() => {
      lifecycleHistory.push('afterOpen');
    });
    const beforeCloseFn = vi.fn(() => {
      lifecycleHistory.push('beforeClose');
    });
    const afterCloseFn = vi.fn(() => {
      lifecycleHistory.push('afterClose');
    });
    const openFn = vi.fn(() => {
      lifecycleHistory.push('open');
    });

    const route = createVirtualRoute({
      checkOpened: checkOpenedFn,
      beforeOpen: beforeOpenFn,
      afterOpen: afterOpenFn,
      open: openFn,
      afterClose: afterCloseFn,
      beforeClose: beforeCloseFn,
    });

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);
    expect(route.params).toBeNull();
    expect(beforeOpenFn).toBeCalledTimes(0);
    expect(afterOpenFn).toBeCalledTimes(0);
    expect(beforeCloseFn).toBeCalledTimes(0);
    expect(afterCloseFn).toBeCalledTimes(0);
    expect(openFn).toBeCalledTimes(0);

    history.push('/foo');
    await when(() => history.locationUrl === '/foo');

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);
    expect(route.params).toEqual(null);
    expect(beforeOpenFn).toBeCalledTimes(1);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(beforeCloseFn).toBeCalledTimes(0);
    expect(afterCloseFn).toBeCalledTimes(0);
    expect(openFn).toBeCalledTimes(1);

    expect(lifecycleHistory).toEqual(['beforeOpen', 'open', 'afterOpen']);

    expect(checkOpenedFn).toBeCalledTimes(3);
    expect(checkOpenedFn).toHaveBeenNthCalledWith(1, route);

    await route.close();

    expect(route.isOpened).toBe(false);
    expect(beforeCloseFn).toBeCalledTimes(1);
    expect(afterCloseFn).toBeCalledTimes(1);

    expect(lifecycleHistory).toEqual([
      'beforeOpen',
      'open',
      'afterOpen',
      'beforeClose',
      'afterClose',
    ]);
  });

  it('should handle route rejection in beforeOpen callback', async () => {
    const beforeOpenFn = vi.fn(() => false);
    const afterOpenFn = vi.fn();
    const openFn = vi.fn();

    const route = createVirtualRoute({
      beforeOpen: beforeOpenFn,
      afterOpen: afterOpenFn,
      open: openFn,
    });

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();

    await route.open();

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();
    expect(beforeOpenFn).toBeCalledTimes(1);
    expect(afterOpenFn).toBeCalledTimes(0);
    expect(openFn).toBeCalledTimes(0);
  });

  it('should handle route rejection in open callback', async () => {
    const beforeOpenFn = vi.fn();
    const afterOpenFn = vi.fn();
    const openFn = vi.fn(() => false);

    const route = createVirtualRoute({
      beforeOpen: beforeOpenFn,
      afterOpen: afterOpenFn,
      open: openFn,
    });

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();

    await route.open();

    expect(route.isOpening).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.params).toBeNull();
    expect(beforeOpenFn).toBeCalledTimes(1);
    expect(afterOpenFn).toBeCalledTimes(0);
    expect(openFn).toBeCalledTimes(1);
  });

  it('should require params when TParams has required fields', async () => {
    const route = new VirtualRoute<{ id: string; name: string }>();

    await route.open({ id: '123', name: 'test' });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ id: '123', name: 'test' });
  });

  it('should allow optional params when TParams has optional fields', async () => {
    const route = new VirtualRoute<{ id: string; name?: string }>();

    await route.open({ id: '123' });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ id: '123' });

    await route.close();
    await route.open({ id: '456', name: 'test' });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ id: '456', name: 'test' });
  });

  it('should enforce type safety for params with complex required structure', async () => {
    const route = new VirtualRoute<{
      user: { id: number; email: string };
      settings: { theme: string; notifications: boolean };
    }>();

    await route.open({
      user: { id: 123, email: 'test@example.com' },
      settings: { theme: 'dark', notifications: true },
    });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({
      user: { id: 123, email: 'test@example.com' },
      settings: { theme: 'dark', notifications: true },
    });
  });

  it('should handle route rejection in beforeClose callback', async () => {
    const beforeOpenFn = vi.fn();
    const afterOpenFn = vi.fn(() => {
      history.push('/foo');
    });
    const beforeCloseFn = vi.fn(() => false);
    const afterCloseFn = vi.fn();

    const route = createVirtualRoute({
      beforeOpen: beforeOpenFn,
      afterOpen: afterOpenFn,
      beforeClose: beforeCloseFn,
      afterClose: afterCloseFn,
    });

    await route.open();
    expect(route.isOpened).toBe(true);

    await route.close();

    expect(route.isOpening).toBe(false);
    expect(route.isClosing).toBe(false);
    expect(beforeOpenFn).toBeCalledTimes(1);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(beforeCloseFn).toBeCalledTimes(1);
    expect(afterCloseFn).toBeCalledTimes(0);
  });

  it('should properly handle query parameter updates during open', async () => {
    const route = new VirtualRoute<{}>();

    expect(route.query.data).toEqual({});

    await route.open({}, { query: { foo: 'bar' }, replace: false });

    expect(route.isOpened).toBe(true);
    expect(route.query.data).toEqual({ foo: 'bar' });
  });

  it('should properly handle params with complex types', async () => {
    const route = new VirtualRoute<{
      user: { id: number; name: string };
      items: string[];
    }>();

    const userData = { id: 123, name: 'John Doe' };
    const itemsData = ['item1', 'item2', 'item3'];

    await route.open({ user: userData, items: itemsData });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ user: userData, items: itemsData });
  });

  it('should properly handle params with nested objects', async () => {
    const route = new VirtualRoute<{
      profile: {
        personal: { firstName: string; lastName: string };
        contact: { email: string; phone: string };
      };
    }>();

    const profileData = {
      personal: { firstName: 'Jane', lastName: 'Smith' },
      contact: { email: 'jane@example.com', phone: '123-456-7890' },
    };

    await route.open({ profile: profileData });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ profile: profileData });
  });

  it('should properly handle params with optional properties', async () => {
    const route = new VirtualRoute<{
      id: string;
      name?: string;
      active?: boolean;
    }>();

    await route.open({ id: '123', name: 'Test User', active: true });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({
      id: '123',
      name: 'Test User',
      active: true,
    });

    await route.close();
    await route.open({ id: '456' });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ id: '456' });
  });

  it('afterUpdate should fire when open() is called while route is already opened', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new VirtualRoute<{ id: string }>({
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
    expect(afterUpdateFn).toBeCalledWith({ id: '2' }, route);
  });

  it('afterUpdate should fire when query params change while route is opened', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new VirtualRoute<{}>({
      afterOpen: afterOpenFn,
      afterUpdate: afterUpdateFn,
    });

    await route.open();
    await when(() => route.isOpened);

    expect(route.isOpened).toBe(true);
    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(0);

    route.query.update({ tab: 'profile' });
    await when(() => afterUpdateFn.mock.calls.length > 0);

    expect(afterOpenFn).toBeCalledTimes(1);
    expect(afterUpdateFn).toBeCalledTimes(1);
  });

  it('afterUpdate should NOT fire when route is closed', async () => {
    const afterUpdateFn = vi.fn();

    const route = new VirtualRoute<{}>({
      afterUpdate: afterUpdateFn,
    });

    expect(route.isOpened).toBe(false);
    expect(afterUpdateFn).toBeCalledTimes(0);
  });

  it('afterUpdate should not double-fire when open() is called while already opened', async () => {
    const afterUpdateFn = vi.fn();

    const route = new VirtualRoute<{ id: string }>({
      afterUpdate: afterUpdateFn,
    });

    await route.open({ id: '1' });
    await when(() => route.isOpened);

    expect(afterUpdateFn).toBeCalledTimes(0);

    await route.open({ id: '2' });
    await when(() => afterUpdateFn.mock.calls.length > 0);

    expect(afterUpdateFn).toBeCalledTimes(1);
  });

  it('afterOpen should only fire on initial open, afterUpdate on subsequent changes', async () => {
    const afterOpenFn = vi.fn();
    const afterUpdateFn = vi.fn();

    const route = new VirtualRoute<{ id: string }>({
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

    // Close and re-open
    await route.close();
    expect(route.isOpened).toBe(false);

    await route.open({ id: '3' });
    expect(afterOpenFn).toBeCalledTimes(2);
    expect(afterUpdateFn).toBeCalledTimes(1);
  });

  it('should properly handle route destruction', async () => {
    const route = new VirtualRoute<{}>();

    await route.open();
    expect(route.isOpened).toBe(true);

    route.destroy();

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);
    expect(route.isClosing).toBe(false);
  });

  it('destroys an open route on abort without changing the URL', async () => {
    const controller = new AbortController();
    const afterOpen = vi.fn();
    const close = vi.fn(() => history.replace('/other', null));
    const afterClose = vi.fn();
    const route = createVirtualRoute({
      abortSignal: controller.signal,
      afterOpen,
      close,
      afterClose,
    });
    await route.open();
    const onOpenedChange = vi.fn();
    const unwatch = when(() => !route.isOpened, onOpenedChange);

    try {
      controller.abort();

      expect(route.isOpened).toBe(false);
      expect(onOpenedChange).toHaveBeenCalledOnce();
      await route.open(undefined, { query: { modal: 'help' } });
      await route.close();
      expect(history.locationUrl).toBe('/');
      expect(afterOpen).toHaveBeenCalledOnce();
      expect(close).not.toHaveBeenCalled();
      expect(afterClose).not.toHaveBeenCalled();
    } finally {
      unwatch();
    }
  });

  it('removes the abort listener when a virtual route is destroyed manually', () => {
    const controller = new AbortController();
    const add = vi.spyOn(controller.signal, 'addEventListener');
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const route = createVirtualRoute({ abortSignal: controller.signal });
    const destroy = vi.spyOn(route, 'destroy');

    route.destroy();

    const listeners = add.mock.calls
      .filter(([type]) => type === 'abort')
      .map(([, listener]) => listener);
    expect(listeners.length).toBeGreaterThan(0);
    for (const listener of listeners) {
      expect(remove).toHaveBeenCalledWith('abort', listener);
    }
    controller.abort();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('skips initialization hooks when the signal is already aborted', async () => {
    const initialParams = vi.fn(() => null);
    const checkOpened = vi.fn(() => true);
    const afterOpen = vi.fn();
    const route = createVirtualRoute<{}>({
      abortSignal: AbortSignal.abort(),
      initialParams,
      checkOpened,
      afterOpen,
    });

    await route.open();
    expect(route.isOpened).toBe(false);
    expect(initialParams).not.toHaveBeenCalled();
    expect(checkOpened).not.toHaveBeenCalled();
    expect(afterOpen).not.toHaveBeenCalled();
  });

  it('destroys the route if the initial afterOpen hook aborts the signal', () => {
    const controller = new AbortController();
    const afterOpen = vi.fn(() => controller.abort());
    const route = createVirtualRoute({
      abortSignal: controller.signal,
      checkOpened: () => true,
      afterOpen,
    });

    expect(afterOpen).toHaveBeenCalledOnce();
    expect(route.isOpened).toBe(false);
  });

  it.each([
    false,
    true,
  ])('disposes reactions if the initial afterOpen throws with abort=%s', (abort) => {
    const controller = new AbortController();
    const opened = observable.box(true);

    expect(() =>
      createVirtualRoute({
        abortSignal: controller.signal,
        checkOpened: () => opened.get(),
        afterOpen: (_, route) => {
          onTestFinished(() => route.destroy());
          if (abort) controller.abort();
          throw new Error('afterOpen failed');
        },
      }),
    ).toThrow('afterOpen failed');
    expect(getObserverTree(opened).observers).toBeUndefined();
  });

  it('skips auto-open params if the initial reaction aborts the signal', () => {
    const controller = new AbortController();
    const checkOpened = vi
      .fn(() => {
        controller.abort();
        return true;
      })
      .mockReturnValueOnce(false);
    const getAutoOpenParams = vi.fn();
    const route = createVirtualRoute({
      abortSignal: controller.signal,
      checkOpened,
      getAutoOpenParams,
    });

    expect(checkOpened).toHaveBeenCalledTimes(2);
    expect(getAutoOpenParams).not.toHaveBeenCalled();
    expect(route.isOpened).toBe(false);
  });

  it.each([
    'beforeOpen',
    'open',
  ] as const)('does not change the URL if %s aborts', async (hook) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const open = vi.fn(hook === 'open' ? abort : undefined);
    const afterOpen = vi.fn();
    const route = createVirtualRoute({
      abortSignal: controller.signal,
      beforeOpen: hook === 'beforeOpen' ? abort : undefined,
      open,
      afterOpen,
    });

    await route.open(undefined, { query: { modal: 'help' } });

    expect(open).toHaveBeenCalledTimes(hook === 'open' ? 1 : 0);
    expect(history.locationUrl).toBe('/');
    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);
    expect(afterOpen).not.toHaveBeenCalled();
  });

  it('skips afterOpen if a params observer aborts', async () => {
    const controller = new AbortController();
    const afterOpen = vi.fn();
    const route = createVirtualRoute<{ id: string }>({
      abortSignal: controller.signal,
      afterOpen,
    });
    const unwatch = observe(route, 'params', () => controller.abort());

    try {
      await route.open({ id: '1' });

      expect(route.isOpened).toBe(false);
      expect(afterOpen).not.toHaveBeenCalled();
    } finally {
      unwatch();
    }
  });

  it('stays closed if a MobX status intercept aborts before the open commit', async () => {
    const controller = new AbortController();
    const afterOpen = vi.fn();
    const route = createVirtualRoute({
      abortSignal: controller.signal,
      afterOpen,
    });
    onTestFinished(() => route.destroy());
    onTestFinished(
      intercept(route, (change) => {
        if (
          change.type === 'update' &&
          change.name === 'status' &&
          change.newValue === 'opened'
        ) {
          controller.abort();
        }
        return change;
      }),
    );
    await route.open();
    expect(controller.signal.aborted).toBe(true);
    expect(route.isOpened).toBe(false);
    expect(afterOpen).not.toHaveBeenCalled();
  });

  it('lets an in-flight close finish after manual destruction', async () => {
    const close = vi.fn();
    const afterClose = vi.fn();
    const route = createVirtualRoute({ close, afterClose });
    await route.open();

    const closing = route.close();
    route.destroy();

    await expect(closing).resolves.toBe(true);
    expect(close).toHaveBeenCalledOnce();
    expect(afterClose).toHaveBeenCalledOnce();
    expect(route.isOpened).toBe(false);
  });

  it.each([
    'automatic close',
    'explicit close followed by abort',
  ])('cancels a pending %s after manual destruction', async (kind) => {
    const controller = new AbortController();
    const opened = observable.box(true);
    const pendingClose = Promise.withResolvers<void>();
    const beforeClose = vi.fn(() => pendingClose.promise);
    const close = vi.fn(() => history.replace('/other', null));
    const afterClose = vi.fn();
    const route = createVirtualRoute({
      abortSignal: controller.signal,
      checkOpened: () => opened.get(),
      beforeClose,
      close,
      afterClose,
    });

    const explicit = kind !== 'automatic close';
    const closing = explicit
      ? route.close()
      : runInAction(() => opened.set(false));
    expect(beforeClose).toHaveBeenCalledOnce();
    route.destroy();
    if (explicit) controller.abort();
    pendingClose.resolve();

    await expect(closing ?? pendingClose.promise).resolves.toBeUndefined();
    expect(route.isClosing).toBe(false);
    expect(close).not.toHaveBeenCalled();
    expect(afterClose).not.toHaveBeenCalled();
    expect(history.location.pathname).toBe('/');
  });

  it.each([
    'beforeClose',
    'close',
  ] as const)('does not restore opening after destroy when %s vetoes closing', async (vetoHook) => {
    const pendingOpen = Promise.withResolvers<void>();
    const pendingClose = Promise.withResolvers<void>();
    const close = vi.fn(() => (vetoHook === 'close' ? false : undefined));
    const afterClose = vi.fn();
    const route = createVirtualRoute({
      beforeOpen: () => pendingOpen.promise,
      beforeClose: async () => {
        await pendingClose.promise;
        if (vetoHook === 'beforeClose') return false;
      },
      close,
      afterClose,
    });

    const opening = route.open();
    expect(route.isOpening).toBe(true);
    const closing = route.close();
    expect(route.isClosing).toBe(true);
    route.destroy();
    pendingClose.resolve();
    await expect(closing).resolves.toBeUndefined();
    pendingOpen.resolve();
    await opening;

    expect(route.isOpening).toBe(false);
    expect(route.isClosing).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(close).toHaveBeenCalledTimes(vetoHook === 'close' ? 1 : 0);
    expect(afterClose).not.toHaveBeenCalled();
  });

  it('skips afterClose if an observer aborts while closing is committed', async () => {
    const controller = new AbortController();
    const afterClose = vi.fn();
    const route = createVirtualRoute<{ id: string }>({
      abortSignal: controller.signal,
      afterClose,
    });
    await route.open({ id: '1' });
    const unwatch = when(
      () => route.params === null,
      () => controller.abort(),
    );

    try {
      await route.close();

      expect(afterClose).not.toHaveBeenCalled();
      expect(route.isOpened).toBe(false);
    } finally {
      unwatch();
    }
  });

  it.each([
    'beforeClose',
    'close',
  ] as const)('interrupts closing if %s aborts', async (hook) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const close = vi.fn(
      hook === 'close' ? abort : () => history.replace('/other', null),
    );
    const afterClose = vi.fn();
    const route = createVirtualRoute<{ id: string }>({
      abortSignal: controller.signal,
      beforeClose: hook === 'beforeClose' ? abort : undefined,
      close,
      afterClose,
    });
    const params = { id: '1' };
    await route.open(params);

    await expect(route.close()).resolves.toBeUndefined();

    expect(history.locationUrl).toBe('/');
    expect(route.params).toEqual(params);
    expect(route.isOpened).toBe(false);
    expect(route.isClosing).toBe(false);
    expect(close).toHaveBeenCalledTimes(hook === 'close' ? 1 : 0);
    expect(afterClose).not.toHaveBeenCalled();
  });

  it('should handle concurrent open operations correctly', async () => {
    const route = new VirtualRoute<{}>();

    const promise1 = route.open();
    const promise2 = route.open();

    await Promise.all([promise1, promise2]);

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);
  });

  it('can auto-close after a manual open finishes while an earlier one is pending', async ({
    signal,
  }) => {
    const checker = observable.box(true);
    const first = Promise.withResolvers<boolean>();
    const afterClose = vi.fn();
    const route = createVirtualRoute<{ id: string }>({
      abortSignal: signal,
      checkOpened: () => checker.get(),
      beforeOpen: ({ id }) => (id === 'first' ? first.promise : undefined),
      afterClose,
    });

    const opening = route.open({ id: 'first' });
    await route.open({ id: 'second' });
    runInAction(() => checker.set(false));
    first.resolve(false);
    await opening;

    expect(afterClose).toHaveBeenCalledOnce();
    expect(route.params).toBeNull();
  });

  it('should enforce type safety: required params when TParams has required fields', () => {
    const route = new VirtualRoute<{ id: string; name: string }>();

    expectTypeOf(route.open)
      .parameter(0)
      .toEqualTypeOf<{ id: string; name: string }>();
  });

  it('should enforce type safety: optional params when TParams has optional fields', () => {
    const route = new VirtualRoute<{ id: string; name?: string }>();

    expectTypeOf(route.open)
      .parameter(0)
      .toEqualTypeOf<{ id: string; name?: string }>();
  });

  it('should enforce type safety: complex required structure params', () => {
    const route = new VirtualRoute<{
      user: { id: number; email: string };
      settings: { theme: string; notifications: boolean };
    }>();

    expectTypeOf(route.open).parameter(0).toEqualTypeOf<{
      user: { id: number; email: string };
      settings: { theme: string; notifications: boolean };
    }>();
  });

  it('should handle empty params object correctly', async () => {
    const route = new VirtualRoute<{}>();

    await route.open({});

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({});

    await route.close();
    expect(route.isOpened).toBe(false);
  });

  it('should handle null params correctly', async () => {
    const route = new VirtualRoute<{}>();

    await route.open(null as any);

    expect(route.isOpened).toBe(true);
    expect(route.params).toBeNull();

    await route.close();
    expect(route.isOpened).toBe(false);
  });

  it('should handle undefined params correctly', async () => {
    const route = new VirtualRoute<{}>();

    await route.open(undefined as any);

    expect(route.isOpened).toBe(true);
    expect(route.params).toBeNull();

    await route.close();
    expect(route.isOpened).toBe(false);
  });

  it('should properly handle deeply nested object parameters', async () => {
    const route = new VirtualRoute<{
      data: {
        user: {
          profile: {
            personal: {
              firstName: string;
              lastName: string;
            };
            contact: {
              email: string;
              phone: string;
            };
          };
        };
      };
    }>();

    const deepData = {
      data: {
        user: {
          profile: {
            personal: {
              firstName: 'John',
              lastName: 'Doe',
            },
            contact: {
              email: 'john@example.com',
              phone: '123-456-7890',
            },
          },
        },
      },
    };

    await route.open(deepData);

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual(deepData);
  });

  it('should properly handle array parameters with complex types', async () => {
    const route = new VirtualRoute<{
      items: Array<{ id: number; name: string; tags: string[] }>;
      metadata: { count: number; total: number };
    }>();

    const complexItems = [
      { id: 1, name: 'Item 1', tags: ['tag1', 'tag2'] },
      { id: 2, name: 'Item 2', tags: ['tag3'] },
    ];

    const metadata = { count: 2, total: 10 };

    await route.open({ items: complexItems, metadata });

    expect(route.isOpened).toBe(true);
    expect(route.params).toEqual({ items: complexItems, metadata });
  });

  it('route should be opened at start of creation', async () => {
    vi.useFakeTimers();

    history.push('/foo');

    const checkOpened = vi.fn(() => {
      return history.location.pathname === '/foo';
    });

    const route = new VirtualRoute({
      checkOpened,
    });
    expect(route.isOpened).toBe(true);

    sleep(10);
    await vi.runAllTimersAsync();

    expect(checkOpened).toBeCalledTimes(2);
  });

  it('route should not be opened at start of creation', async () => {
    vi.useFakeTimers();
    history.push('/foo');
    const checkOpenedFn = vi.fn(() => history.location.pathname === '/bar');
    const route = new VirtualRoute({
      checkOpened: checkOpenedFn,
    });
    expect(route.isOpened).toBe(false);
    sleep(10);
    await vi.runAllTimersAsync();
    expect(checkOpenedFn).toBeCalledTimes(2);
  });

  it('applies a checker added after creation, then handles replacement and removal', async ({
    signal,
  }) => {
    const route = createVirtualRoute({ abortSignal: signal });
    await route.open();

    const first = observable.box(false);
    route.setOpenChecker(() => first.get());
    expect(route.isClosing).toBe(true);
    await when(() => !route.isClosing, { signal });
    expect(route.isOpened).toBe(false);

    const replacement = vi.fn(() => true);
    route.setOpenChecker(replacement);
    await when(() => route.isOpened, { signal });
    expect(replacement).toHaveBeenCalledOnce();
    expect(getObserverTree(first).observers).toBeUndefined();

    route.setOpenChecker(undefined);
    expect(route.isOuterOpened).toBeUndefined();
    expect(route.isClosing).toBe(true);
    await when(() => !route.isClosing, { signal });
    expect(route.isOpened).toBe(false);
  });

  it('disposes the checker when its first evaluation aborts', () => {
    const controller = new AbortController();
    const opened = observable.box(true);
    const checkOpened = vi.fn(() => {
      const result = opened.get();
      controller.abort();
      return result;
    });
    const route = createVirtualRoute({ abortSignal: controller.signal });

    route.setOpenChecker(checkOpened);

    expect(checkOpened).toHaveBeenCalledOnce();
    expect(route.isOpened).toBe(false);
    expect(getObserverTree(opened).observers).toBeUndefined();
  });

  it('count of checkOpened function calls due to isOpened getter usage', async () => {
    vi.useFakeTimers();

    history.push('/foo');

    const checkOpened = vi.fn(() => {
      return history.location.pathname === '/foo';
    });

    const route = new VirtualRoute({
      checkOpened,
    });
    expect(checkOpened).toBeCalledTimes(2);
    expect(route.isOpened).toBe(true);
    expect(route.isOpened).toBe(true);
    expect(route.isOpened).toBe(true);
    expect(checkOpened).toBeCalledTimes(2);

    sleep(10);
    await vi.runAllTimersAsync();

    expect(checkOpened).toBeCalledTimes(2);

    history.push('/bar');
    expect(checkOpened).toBeCalledTimes(3);
    expect(route.isOpened).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(checkOpened).toBeCalledTimes(3);

    sleep(10);
    await vi.runAllTimersAsync();

    expect(checkOpened).toBeCalledTimes(3);
    expect(route.isOpened).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(route.isOpened).toBe(false);
    expect(checkOpened).toBeCalledTimes(3);

    sleep(10);
    await vi.runAllTimersAsync();

    expect(checkOpened).toBeCalledTimes(3);
  });

  it('should be called afterOpen if route is opened at start', async () => {
    vi.useFakeTimers();

    history.push('/foo?modal=new-thing');

    const afterOpenFn = vi.fn();

    const route = createVirtualRoute({
      checkOpened: (it) => it.query.data.modal === 'new-thing',
      open: (_, it) => it.query.update({ modal: 'new-thing' }),
      close: (it) => it.query.update({ modal: null }),
      afterOpen: afterOpenFn,
    });

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);
    expect(afterOpenFn).toBeCalledTimes(1);
  });

  it('close virtual route in after open handler', async () => {
    vi.useFakeTimers();

    history.push('/foo?modal=new-thing');

    const afterOpenFn = vi.fn();
    const openFn = vi.fn();
    const closeFn = vi.fn();

    const route = createVirtualRoute({
      checkOpened: (it) => it.query.data.modal === 'new-thing',
      open: (_, it) => {
        openFn();
        it.query.update({ modal: 'new-thing' });
      },
      close: (it) => {
        closeFn();
        it.query.update({ modal: null });
      },
      afterOpen: afterOpenFn,
    });

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);

    route.close();
    expect(route.isClosing).toBe(true);
    await vi.runAllTimersAsync();

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);

    await vi.runAllTimersAsync();

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);

    expect(afterOpenFn).toBeCalledTimes(1);
    expect(openFn).toBeCalledTimes(0);
    expect(closeFn).toBeCalledTimes(1);

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);

    sleep(10);
    await vi.runAllTimersAsync();

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);

    expect(afterOpenFn).toBeCalledTimes(1);
    expect(openFn).toBeCalledTimes(0);
    expect(closeFn).toBeCalledTimes(1);

    route.query.update({ modal: 'new-thing' });
    expect(route.isOpening).toBe(true);
    await vi.runAllTimersAsync();

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);

    expect(afterOpenFn).toBeCalledTimes(2);
    expect(openFn).toBeCalledTimes(1);
    expect(closeFn).toBeCalledTimes(1);

    route.query.update({ modal: null });
    expect(route.isClosing).toBe(true);
    await vi.runAllTimersAsync();

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);

    expect(afterOpenFn).toBeCalledTimes(2);
    expect(openFn).toBeCalledTimes(1);
    expect(closeFn).toBeCalledTimes(2);

    route.query.update({ modal: 'new-thing' });
    expect(route.isOpening).toBe(true);
    await vi.runAllTimersAsync();

    expect(route.isOpened).toBe(true);
    expect(route.isOpening).toBe(false);

    expect(afterOpenFn).toBeCalledTimes(3);
    expect(openFn).toBeCalledTimes(2);
    expect(closeFn).toBeCalledTimes(2);

    route.close();
    expect(route.isClosing).toBe(true);
    await vi.runAllTimersAsync();

    expect(route.isOpened).toBe(false);
    expect(route.isOpening).toBe(false);

    expect(afterOpenFn).toBeCalledTimes(3);
    expect(openFn).toBeCalledTimes(2);
    expect(closeFn).toBeCalledTimes(3);

    await vi.runAllTicks().runAllTimers().runAllTimersAsync();
  });
});
