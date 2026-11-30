# VirtualRoute

URL-less route.  
This class behaves like `Route`, but its open state is controlled by user-defined `checkOpened` / `open` / `close` handlers instead of URL matching. Typical use cases: modals, feature toggles, tabs, conditional UI states.

## Constructor

```ts
createVirtualRoute(config?: VirtualRouteConfiguration<TParams>)
new VirtualRoute(config?: VirtualRouteConfiguration<TParams>)
```

_Simple example:_  

```ts
const profileDialogRoute = createVirtualRoute<{ userId: string }>();

await profileDialogRoute.open({ userId: '42' });

profileDialogRoute.isOpened; // true
profileDialogRoute.params; // { userId: '42' }

await profileDialogRoute.close();

profileDialogRoute.isOpened; // false
profileDialogRoute.params; // null
```

_Custom open close state handling:_  
```ts
const ageModalRoute = createVirtualRoute<{ age: number }>({
  initialParams: { age: 0 },
  checkOpened: (route) => route.query.data.showAgeModal === 'true',
  open: (params, route) =>
    route.query.update({
      ...params,
      showAgeModal: 'true',
    }),
  close: (route) =>
    route.query.update({
      showAgeModal: undefined,
    }),
});
```

## Properties and methods

### `isOpened` <Badge type="tip" text="computed" />
Main flag for UI: `true` means route is currently open.

```ts
const dialogRoute = createVirtualRoute({
  checkOpened: (route) => route.query.data.modal === 'profile',
});

dialogRoute.isOpened; // use this in components to show/hide dialog
```

### `isOpening` <Badge type="tip" text="computed" />
`true` while async opening logic is still running.

```ts
const slowRoute = createVirtualRoute({
  open: async () => {
    await new Promise((r) => setTimeout(r, 400));
  },
});

slowRoute.open();
slowRoute.isOpening; // true for a short time
```

### `isClosing` <Badge type="tip" text="computed" />
`true` while closing is in progress.

```ts
const route = createVirtualRoute({
  close: () => {
    localStorage.setItem('lastModal', 'closed');
  },
});

route.close();
route.isClosing; // true while close is being processed
```

### `params` <Badge type="info" text="observable" />
Stores current route params; after successful close becomes `null`.

```ts
const panelRoute = createVirtualRoute<{ tab: 'info' | 'settings' }>();

await panelRoute.open({ tab: 'settings' });
panelRoute.params?.tab; // 'settings'

await panelRoute.close();
panelRoute.params; // null
```

### `query`
Access to query params object used by this route.

```ts
const filtersRoute = createVirtualRoute({
  checkOpened: (route) => route.query.data.filters === '1',
});

filtersRoute.query.update({ filters: '1' });
```

#### Typed query params

Pass the 2nd generic to get type-checked query params in `open()` and `createUrl()`:

```ts
const modalRoute = createVirtualRoute<
  { id: string },
  { modal: string; tab?: string }
>({
  checkOpened: (route) => route.query.data.modal === 'profile',
});

await modalRoute.open({ id: '42' }, { query: { modal: 'profile' } });
```

> **Note:** `query.data` always returns `Record<string, string>` — same as `Route`. For typed access, use `QueryParam` with [`queryParamPresets`](/core/query#queryparampresets).

### `open(params?, extra?)` <Badge type="info" text="action" />
Opens the route manually and optionally updates query.

```ts
const profileRoute = createVirtualRoute<{ userId: string }>();

await profileRoute.open(
  { userId: '42' },
  { query: { modal: 'profile' }, replace: true },
);
```

### `close()` <Badge type="info" text="action" />
Closes the route manually.

```ts
const helpRoute = createVirtualRoute({
  checkOpened: (route) => route.query.data.modal === 'help',
});

await helpRoute.close();
```

### `setOpenChecker()` <Badge type="info" text="action" />
Changes open condition at runtime.

```ts
const route = createVirtualRoute();

route.setOpenChecker((r) => r.query.data.modal === 'settings');
```

### `isOuterOpened` <Badge type="info" text="observable.ref" />
Raw result of current `checkOpened`. Usually needed only for debugging.

```ts
const route = createVirtualRoute({
  checkOpened: (r) => r.query.data.modal === 'x',
});

console.log(route.isOuterOpened);
```

## Configuration

Interface: `VirtualRouteConfiguration<TParams>`.

### `abortSignal`
Aborting the signal destroys the route and stops its reactions. It does not run
the `close()` lifecycle hooks or change the URL. If you need those hooks, call
and await `close()` before aborting. Calling `destroy()` manually removes the
abort listener and cancels automatic closing. An explicit `close()` already in
progress can still finish after a manual `destroy()` unless the signal is also
aborted.

```ts
const controller = new AbortController();
const route = createVirtualRoute({
  abortSignal: controller.signal,
});

controller.abort();
```

### `queryParams`
Custom query params implementation for this route.

```ts
const route = createVirtualRoute({
  queryParams: myCustomQueryParams,
});
```

### `initialParams`
Initial params value or factory `(route) => params`.

```ts
const route = createVirtualRoute<{ page: number }>({
  initialParams: { page: 1 },
});
```

### `checkOpened`
Function `(route) => boolean` that defines external open state.

```ts
const route = createVirtualRoute({
  checkOpened: (r) => r.query.data.modal === 'auth',
});
```

### `getAutoOpenParams`
Called when `checkOpened` turns `true` and route auto-opens.

Example:
```ts
const modalRoute = createVirtualRoute<{ id: string | null }>({
  checkOpened: (route) => Boolean(route.query.data.modalId),
  getAutoOpenParams: (route) => ({
    params: {
      id: String(route.query.data.modalId ?? ''),
    },
    extra: {
      query: { modal: 'true' },
      replace: true,
    },
  }),
});
```

### `beforeOpen`
Hook `(params, route) => void | boolean | Promise<void | boolean>`.
Return `false` to reject opening.

Example:
```ts
const authModalRoute = createVirtualRoute<{ redirectTo?: string }>({
  checkOpened: (route) => route.query.data.modal === 'auth',
  beforeOpen: (params) => {
    if (!auth.canOpenModal) {
      return false;
    }

    if (params?.redirectTo && !params.redirectTo.startsWith('/')) {
      return false;
    }
  },
});
```

### `open`
Custom open handler `(params, route) => void | boolean | Promise<void | boolean>`.
Return `false` to reject opening.

```ts
const route = createVirtualRoute<{ id: string }>({
  open: (params, r) => {
    r.query.update({ modalId: params?.id });
  },
});
```

### `afterOpen`
Hook called after successful opening.

```ts
const route = createVirtualRoute({
  afterOpen: () => {
    analytics.track('modal_opened');
  },
});
```

### `afterUpdate`
Hook called when the route is already open and its params or query params change. Receives the current params and the route instance — same signature as `afterOpen`.

Triggers include:
- `open()` called while the route is already open
- Query params change while the route is open

```ts
const modalRoute = createVirtualRoute<{ tab: string }>({
  afterOpen: (params) => {
    console.log('Modal opened, tab:', params?.tab);
  },
  afterUpdate: (params) => {
    console.log('Modal updated, tab:', params?.tab);
  },
});

await modalRoute.open({ tab: 'info' });
// Log: "Modal opened, tab: info"

await modalRoute.open({ tab: 'settings' });
// Log: "Modal updated, tab: settings" (afterUpdate, not afterOpen)
```

### `beforeClose`
Hook `() => void | boolean | Promise<void | boolean>`.
Return `false` to reject closing.

Example:
```ts
const editorModalRoute = createVirtualRoute({
  checkOpened: (route) => route.query.data.modal === 'editor',
  beforeClose: () => {
    if (hasUnsavedChanges) {
      return false;
    }
  },
});
```

### `close`
Custom close handler `(route) => void | boolean`.
Return `false` to reject closing.

```ts
const route = createVirtualRoute({
  close: (r) => {
    r.query.update({ modal: undefined });
  },
});
```

### `afterClose`
Hook called after successful closing.

```ts
const route = createVirtualRoute({
  afterClose: () => {
    analytics.track('modal_closed');
  },
});
```

### `meta`
Arbitrary metadata in configuration object (not exposed as a `VirtualRoute` instance field).

Example:

```ts
const route = createVirtualRoute({
  meta: {
    memes: true,
  },
});
```
