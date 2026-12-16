# mobx-route

## 2.2.2

### Patch Changes

- [#67](https://github.com/js2me/mobx-route/pull/67) [`bf75f55`](https://github.com/js2me/mobx-route/commit/bf75f55b87c6d1e9b3402c08f3880913428ada18) Thanks [@js2me](https://github.com/js2me)! - Preserve the current history entry when `beforeOpen` accepts a matched route. Routes with a `baseUrl` now keep nested paths, query parameters, anchors and the forward history after Back.

## 2.2.1

### Patch Changes

- [#65](https://github.com/js2me/mobx-route/pull/65) [`fcd6629`](https://github.com/js2me/mobx-route/commit/fcd662944e8fca0946e20799eabba6922e61cc5e) Thanks [@js2me](https://github.com/js2me)! - Aborting the signal destroys path and virtual routes without changing the URL or running further lifecycle hooks, including when the signal is aborted during route creation. Destroying a route manually removes its abort listener and cancels automatic closing. An explicit virtual route `close()` already in progress can still finish after manual destruction unless the signal is also aborted.

## 2.2.0

### Minor Changes

- [#63](https://github.com/js2me/mobx-route/pull/63) [`ccea55d`](https://github.com/js2me/mobx-route/commit/ccea55d3eb8858df23706f9432b8db2d4e6c5834) Thanks [@js2me](https://github.com/js2me)! - Add compatibility with MobX 7.

## 2.1.3

### Patch Changes

- [`bc7f65b`](https://github.com/js2me/mobx-route/commit/bc7f65b6fc3bb994723473e2a4f9a06f5575d202) Thanks [@js2me](https://github.com/js2me)! - Add support for `mobx-view-model` v11.

## 2.1.2

### Patch Changes

- [`405bd3f`](https://github.com/js2me/mobx-route/commit/405bd3ff55aab2a093e8e722fc41bf5bfa400af1) Thanks [@js2me](https://github.com/js2me)! - fix flaky <RouteViewGroup /> otherwise property work

## 2.1.1

### Patch Changes

- [`dc3332b`](https://github.com/js2me/mobx-route/commit/dc3332bd879c9e24f58744926c275e1860b7525e) Thanks [@js2me](https://github.com/js2me)! - fixed query params (createUrl work)

## 2.1.0

### Minor Changes

- [`233a6e1`](https://github.com/js2me/mobx-route/commit/233a6e112bd74489b01203c6c4cc6b3743108728) Thanks [@js2me](https://github.com/js2me)! - added `isPathMatched` computed getter for `Route`

## 2.0.0

### Major Changes

- [`056e6c0`](https://github.com/js2me/mobx-route/commit/056e6c00c02dbf2ff1be901ad373b04e7cd68d9d) Thanks [@js2me](https://github.com/js2me)! - Fix type-safety bug: `Route.query.data` and `VirtualRoute.query.data` now correctly return `Record<string, string>` instead of the claimed `TQueryParams` type.

  **Breaking Change:** `query.data` is now typed as `Record<string, string>` (the actual runtime type) instead of the `TQueryParams` generic parameter. The `TQueryParams` generic is still used for typing query parameters passed to `open()`, `createUrl()`, and navigation methods.

  If you previously relied on `route.query.data.page` being typed as `number`, you now need to:

  - Use `QueryParam` with `queryParamPresets.number` for per-field typed access
  - Or cast manually: `Number(route.query.data.page)`

- [`4833f27`](https://github.com/js2me/mobx-route/commit/4833f27d16c3aa8e68515a076b5bce2e8da09fc4) Thanks [@js2me](https://github.com/js2me)! - Remove `TParentRoute` generic parameter from `Route`, `RouteConfiguration`, and `createRoute`

  - `Route` now has 4 generics instead of 5: `TPath, TInputParams, TOutputParams, TQueryParams`
  - `RouteConfiguration` now has 4 generics instead of 5
  - `createRoute` now has 4 generics instead of 5 — `TQueryParams` moved from 5th to 4th position
  - `parent` property type changed from `TParentRoute` to `AnyRoute | null`
  - `AnyRoute` and `Infer*` utility types updated to 4 generics

## 1.3.4

### Patch Changes

- [`c8b531f`](https://github.com/js2me/mobx-route/commit/c8b531f83eb7b9ed829769f8ffa1952e1e3d2088) Thanks [@js2me](https://github.com/js2me)! - enhance typings for `Route` `VirtualRoute` -> add generic for query params (last one). It allows to add typings for query

## 1.3.3

### Patch Changes

- [`6d25faf`](https://github.com/js2me/mobx-route/commit/6d25fafa8ea06cf3e73d88235e16c90842b8902d) Thanks [@js2me](https://github.com/js2me)! - send `null`\`undefined`(first arg) to`update()`method for`Route`

## 1.3.2

### Patch Changes

- [`e76638a`](https://github.com/js2me/mobx-route/commit/e76638a33093d5e85939f4a3ea01092971ce0232) Thanks [@js2me](https://github.com/js2me)! - fix flicking isOpening isOpened states for path routes due to `update()` method call

## 1.3.1

### Patch Changes

- [`ccd432f`](https://github.com/js2me/mobx-route/commit/ccd432f977efd2947f8697f0bff7bdd882ee5498) Thanks [@js2me](https://github.com/js2me)! - add "suspense" + "fallback" props for `RouteViewGroup`

## 1.3.0

### Minor Changes

- [`7e7641b`](https://github.com/js2me/mobx-route/commit/7e7641b7c55ad6894da3a6059799ee2a3bd0a532) Thanks [@js2me](https://github.com/js2me)! - `update()` method for `Route`

- [`7e7641b`](https://github.com/js2me/mobx-route/commit/7e7641b7c55ad6894da3a6059799ee2a3bd0a532) Thanks [@js2me](https://github.com/js2me)! - aded `afterUpdate` callback both for `Route` and `VirtualRoute` entities

- [`f9ddde6`](https://github.com/js2me/mobx-route/commit/f9ddde643d6f93db3811667e6056bb698711cb9b) Thanks [@js2me](https://github.com/js2me)! - add `withRoute` mixin for reaching your view models

### Patch Changes

- [`857dd24`](https://github.com/js2me/mobx-route/commit/857dd249321a136415c92e09f3c95f703d6daf17) Thanks [@js2me](https://github.com/js2me)! - fixed problem with mutation params in navigation transaction (beforeOpen scenario)

## 1.2.3

### Patch Changes

- [`13d0143`](https://github.com/js2me/mobx-route/commit/13d014342a4b5874a9910395a24c70a987e66d2d) Thanks [@js2me](https://github.com/js2me)! - better SSR support for RouteViewGroup

## 1.2.2

### Patch Changes

- [`20acaac`](https://github.com/js2me/mobx-route/commit/20acaac16098673cb7b97b4201aa9b074362e093) Thanks [@js2me](https://github.com/js2me)! - fixed route view group work (otherwise should not block opening other routes)

## 1.2.1

### Patch Changes

- [`86d653e`](https://github.com/js2me/mobx-route/commit/86d653e73d5cdb2eae5200cbd38b2fbccf6c09c0) Thanks [@js2me](https://github.com/js2me)! - fixed flicks not found route in <RouteViewGroup /> based on all falsy isOpened\isOpening routes

## 1.2.0

### Minor Changes

- [`0f852c3`](https://github.com/js2me/mobx-route/commit/0f852c34ff8f1c9334a1ab51bf90bfdb76d2e6fe) Thanks [@js2me](https://github.com/js2me)! - all documentation update (fixed typos and mistakes)

### Patch Changes

- [`0f852c3`](https://github.com/js2me/mobx-route/commit/0f852c34ff8f1c9334a1ab51bf90bfdb76d2e6fe) Thanks [@js2me](https://github.com/js2me)! - added `canNavigate` property for `RouteGroup`

- [`0f852c3`](https://github.com/js2me/mobx-route/commit/0f852c34ff8f1c9334a1ab51bf90bfdb76d2e6fe) Thanks [@js2me](https://github.com/js2me)! - fixed `afterClose` callback call for `VirtualRoute`

## 1.1.1

### Patch Changes

- [`22fc7e1`](https://github.com/js2me/mobx-route/commit/22fc7e17fe1b1334d62aa66ba6fd851affd24e85) Thanks [@js2me](https://github.com/js2me)! - update `mobx-location-history` to 9.4.0 (improved QueryParams)

## 1.1.0

### Minor Changes

- [`5688038`](https://github.com/js2me/mobx-route/commit/568803826caac68bd34cddb02a9fba11e12402ab) Thanks [@js2me](https://github.com/js2me)! - added `absolutePath` property for path routes (`createRoute`, `Route`)

## 1.0.0

### Major Changes

- [`fd88b5f`](https://github.com/js2me/mobx-route/commit/fd88b5feeabaea8b71d77af56d8b209de88877d3) Thanks [@js2me](https://github.com/js2me)! - Removed `getAutomatedOpenParams` from `VirtualRouteConfiguration`. Use `getAutoOpenParams` instead.

- [`f62dae6`](https://github.com/js2me/mobx-route/commit/f62dae67e1940b7d5735c5c60ee43362aa470d77) Thanks [@js2me](https://github.com/js2me)! - Removed `protected abortController` property from `Route` and `VirtualRoute`. If you were accessing `abortController` directly, you now need to manage abort/cleanup yourself or use the `abortSignal` config option.

  - `VirtualRoute.isOpened` now returns `false` after `destroy()` is called
  - `VirtualRoute.destroy()` now also sets status to `'unknown'` and explicitly disposes the reaction
  - Added `react-dom` as an optional peer dependency

- [`6df1753`](https://github.com/js2me/mobx-route/commit/6df1753f8118c4110a34219ab64da5307fc44665) Thanks [@js2me](https://github.com/js2me)! - First release. Removed deprecations.

  Removed the deprecated `loadView` API and all props that existed only to support it.

  Dropped the `react-simple-loadable` dependency; it was only used by `loadView`.

### Patch Changes

- [`f62dae6`](https://github.com/js2me/mobx-route/commit/f62dae67e1940b7d5735c5c60ee43362aa470d77) Thanks [@js2me](https://github.com/js2me)! - update all deps to latest

## 0.31.0

### Minor Changes

- [`408064e`](https://github.com/js2me/mobx-route/commit/408064e942e73b535aedc17ee05faac8f6c96b46) Thanks [@js2me](https://github.com/js2me)! - rename `getAutomatedOpenParams` to `getAutoOpenParams` (prev marks as deprecated)

### Patch Changes

- [`408064e`](https://github.com/js2me/mobx-route/commit/408064e942e73b535aedc17ee05faac8f6c96b46) Thanks [@js2me](https://github.com/js2me)! - globally reorganize docs

## 0.30.0

### Minor Changes

- [`8a7027d`](https://github.com/js2me/mobx-route/commit/8a7027d4455c8d5df04b94ea467a6f0eaaa4b014) Thanks [@js2me](https://github.com/js2me)! - Keep the last route params in `RouteViewModel.payload` after a path route is closed.

  This prevents `payload` and `pathParams` from resetting to an empty object when navigation moves to another route, so view models can still access the most recent path params.

## 0.29.1

### Patch Changes

- [`0817c74`](https://github.com/js2me/mobx-route/commit/0817c740182d7fd57887055616e6ef1b3f254f31) Thanks [@js2me](https://github.com/js2me)! - [internal] update dev deps to latest (+ yummies to latest)

- [`330436e`](https://github.com/js2me/mobx-route/commit/330436e4cc30fb44ff80b9d4337c50853306301d) Thanks [@js2me](https://github.com/js2me)! - updated documentations for Route + routeConfig

## 0.29.0

### Minor Changes

- [`cef1617`](https://github.com/js2me/mobx-route/commit/cef161755b9e5bf0c737d00dee923e51dc2817a0) Thanks [@js2me](https://github.com/js2me)! - added `matchPath` method for routes

## 0.28.0

### Minor Changes

- [`f7a3529`](https://github.com/js2me/mobx-route/commit/f7a35296abd5dae33a64cd4973d15fd6142c66a6) Thanks [@js2me](https://github.com/js2me)! - update `mobx-location-history` to `9.3.0`

## 0.27.0

### Minor Changes

- [`caff007`](https://github.com/js2me/mobx-route/commit/caff0079564fd5fcf1dcd4f5807df4502b923227) Thanks [@js2me](https://github.com/js2me)! - update documentation for all project

- [`caff007`](https://github.com/js2me/mobx-route/commit/caff0079564fd5fcf1dcd4f5807df4502b923227) Thanks [@js2me](https://github.com/js2me)! - added more unit tests for react components

- [`caff007`](https://github.com/js2me/mobx-route/commit/caff0079564fd5fcf1dcd4f5807df4502b923227) Thanks [@js2me](https://github.com/js2me)! - rename `createRouteGroup` -> `groupRoutes`

### Patch Changes

- [`29e5197`](https://github.com/js2me/mobx-route/commit/29e5197fcad546a7d105a4bc57b8d3c4454ee800) Thanks [@js2me](https://github.com/js2me)! - mark `loadView` as deprecated

## 0.26.1

### Patch Changes

- [`36a9e65`](https://github.com/js2me/mobx-route/commit/36a9e65b8fa5202a9266a257e2816169ec1a2827) Thanks [@js2me](https://github.com/js2me)! - fixed cache loadable components

## 0.26.0

### Minor Changes

- [`7b8ed7e`](https://github.com/js2me/mobx-route/commit/7b8ed7ece48a08c5b8197fc63ee82d5390949a57) Thanks [@js2me](https://github.com/js2me)! - removed `IRoute` interface (no benefits to stay in source code)

## 0.25.0

### Minor Changes

- [`457f811`](https://github.com/js2me/mobx-route/commit/457f811faaf4d1dc7106171b2a0288bc996d178b) Thanks [@js2me](https://github.com/js2me)! - fixed double unmounts in `RouteViewModel`

## 0.24.0

### Minor Changes

- [`bfa3dac`](https://github.com/js2me/mobx-route/commit/bfa3dac0b9ebd587302242e0649eeabfb099d8be) Thanks [@js2me](https://github.com/js2me)! - added support mobx-view-model 9.x

## 0.23.5

### Patch Changes

- [`ab14c85`](https://github.com/js2me/mobx-route/commit/ab14c8503acc91eb119173d27fc27c47f27cde76) Thanks [@js2me](https://github.com/js2me)! - fix one creation of loadable

- [`ab14c85`](https://github.com/js2me/mobx-route/commit/ab14c8503acc91eb119173d27fc27c47f27cde76) Thanks [@js2me](https://github.com/js2me)! - fixed deviant behaviout of opening\opened routes

## 0.23.4

### Patch Changes

- [`c78911a`](https://github.com/js2me/mobx-route/commit/c78911a77af30c979e706d0bb0d0abe974181709) Thanks [@js2me](https://github.com/js2me)! - fixed bug with open by path match ignoring (route)

## 0.23.3

### Patch Changes

- [`6c2b27a`](https://github.com/js2me/mobx-route/commit/6c2b27a99430fc7932adcf8e99e48b91a72bdad9) Thanks [@js2me](https://github.com/js2me)! - fix path params for route view model

## 0.23.2

### Patch Changes

- [`be514c0`](https://github.com/js2me/mobx-route/commit/be514c02266bb8fee5c8f5df55193176893ce71f) Thanks [@js2me](https://github.com/js2me)! - fixed http https links navigation using `<Link />` component

## 0.23.1

### Patch Changes

- [`afdf5a4`](https://github.com/js2me/mobx-route/commit/afdf5a42d3e7a15151e114b12904052c8459fbbd) Thanks [@js2me](https://github.com/js2me)! - fixed http https links navigation using `<Link />` component

## 0.23.0

### Minor Changes

- [`087ab33`](https://github.com/js2me/mobx-route/commit/087ab3363d365699e73a07f985568e7475944fed) Thanks [@js2me](https://github.com/js2me)! - make href prop is Maybe for Link component

## 0.22.1

### Patch Changes

- [`4422689`](https://github.com/js2me/mobx-route/commit/4422689271f0a9f584d0a9bcec92cadffc5de433) Thanks [@js2me](https://github.com/js2me)! - fix `<Link />` component for more safety process props from bad users

- [`3255c7c`](https://github.com/js2me/mobx-route/commit/3255c7ce8349bdd4d812b3573f74fbc49656303f) Thanks [@js2me](https://github.com/js2me)! - fixed `beforeOpen` `false` case handling

## 0.22.0

### Minor Changes

- [`285385a`](https://github.com/js2me/mobx-route/commit/285385ab27ebdf31e306b3322a63fa08ef651814) Thanks [@js2me](https://github.com/js2me)! - add `useLastOpened` prop for `<RouteViewGroup/>`

- [`cf5d5ce`](https://github.com/js2me/mobx-route/commit/cf5d5ce0dc2ca751654daaad24d004f29b2a7a98) Thanks [@js2me](https://github.com/js2me)! - [internal] added more unit tests for virtual routes / routes

- [`cf5d5ce`](https://github.com/js2me/mobx-route/commit/cf5d5ce0dc2ca751654daaad24d004f29b2a7a98) Thanks [@js2me](https://github.com/js2me)! - BREAKING!: bump `mobx-view-model` **peer dependency** to 8.x + update yummies to 7.x (for `applyObservable` use)

- [`bd70ebf`](https://github.com/js2me/mobx-route/commit/bd70ebf04796b3a4b9d9305ebc9064243251389e) Thanks [@js2me](https://github.com/js2me)! - added async open\close methods for virtual routes

- [`bd70ebf`](https://github.com/js2me/mobx-route/commit/bd70ebf04796b3a4b9d9305ebc9064243251389e) Thanks [@js2me](https://github.com/js2me)! - realized beforeClose, afterOpen, beforeOpen lifecycle methods for virtual routes

### Patch Changes

- [`cf5d5ce`](https://github.com/js2me/mobx-route/commit/cf5d5ce0dc2ca751654daaad24d004f29b2a7a98) Thanks [@js2me](https://github.com/js2me)! - [internal] added unit tests for `routeConfig`

## 0.21.0

### Minor Changes

- [`14d9ff0`](https://github.com/js2me/mobx-route/commit/14d9ff0b41aeaab893d34aa117c13a7ac20d0004) Thanks [@js2me](https://github.com/js2me)! - added `fallbackPath` parameter for cases when `path-to-regexp` thrown an error

- [`14d9ff0`](https://github.com/js2me/mobx-route/commit/14d9ff0b41aeaab893d34aa117c13a7ac20d0004) Thanks [@js2me](https://github.com/js2me)! - safe building route urls using `path-to-regexp` lib

## 0.20.2

### Patch Changes

- [`24dcc38`](https://github.com/js2me/mobx-route/commit/24dcc38985b1e874d1c5fac72b5ec2affd75be51) Thanks [@js2me](https://github.com/js2me)! - fix passing exact parameter for extending routes + update docs

## 0.20.1

### Patch Changes

- [`3d31db2`](https://github.com/js2me/mobx-route/commit/3d31db2e777d26ca34a9a903380b1cad25fe1eaa) Thanks [@js2me](https://github.com/js2me)! - fixed <RouteViewGroup /> navigation with opening routes statements

## 0.20.0

### Minor Changes

- [`413223f`](https://github.com/js2me/mobx-route/commit/413223f4160530a8b9ecb80cd06f019701fdaf9c) Thanks [@js2me](https://github.com/js2me)! - added `exact` option for path routes

- [`397e1f8`](https://github.com/js2me/mobx-route/commit/397e1f8f4ae459c0dff4412e850a9b83265f0241) Thanks [@js2me](https://github.com/js2me)! - rewrite logic for `beforeOpen` hook for Route

## 0.19.0

### Minor Changes

- [`a233d78`](https://github.com/js2me/mobx-route/commit/a233d78e80ca4679229bd6710c6b1730bf281b25) Thanks [@js2me](https://github.com/js2me)! - added `unmount()` method call for `RouteViewModel` when route will be closed

- [`d2dfae5`](https://github.com/js2me/mobx-route/commit/d2dfae59aa334be7dba370f39388c7f7b8293cf6) Thanks [@js2me](https://github.com/js2me)! - modified matcher path regexp for parent routes (when /a/b route is opened then /a route should be opened too)

### Patch Changes

- [`2ff886d`](https://github.com/js2me/mobx-route/commit/2ff886d93d4cb745be5f03d41ff0f0d32909e065) Thanks [@js2me](https://github.com/js2me)! - [internal] build modification

## 0.18.0

### Minor Changes

- [`784ad4c`](https://github.com/js2me/mobx-route/commit/784ad4cae379eb472a716667a1b19a7f5b58eab3) Thanks [@js2me](https://github.com/js2me)! - [internal] migration to mobx-location-history 9.x

## 0.17.0

### Minor Changes

- [`0d99dfb`](https://github.com/js2me/mobx-route/commit/0d99dfb2edff76f61ea04b1e7e4bf8c7a18e77b9) Thanks [@js2me](https://github.com/js2me)! - [internal] migration to yummies 6.x

## 0.16.2

### Patch Changes

- [`988ca41`](https://github.com/js2me/mobx-route/commit/988ca41bd2aa2a4ae6efc9b7250ead77af9ac949) Thanks [@js2me](https://github.com/js2me)! - try to fix bad typings for view-model section (after using zshy)

## 0.16.1

### Patch Changes

- [`24ca151`](https://github.com/js2me/mobx-route/commit/24ca15126dbeeaf2a8176ed83cbe99b1cdc86628) Thanks [@js2me](https://github.com/js2me)! - fix zshy incorrect bundle

## 0.16.0

### Minor Changes

- [`0545391`](https://github.com/js2me/mobx-route/commit/0545391fcc780cb14ca27205ed4b17556fd33f27) Thanks [@js2me](https://github.com/js2me)! - refactor bundle using zshy

### Patch Changes

- [`63e341d`](https://github.com/js2me/mobx-route/commit/63e341d84ab7d9fe4f3a90349d7c13534ce190ca) Thanks [@js2me](https://github.com/js2me)! - update docs layout

## 0.15.0

### Minor Changes

- [`eb9ebb2`](https://github.com/js2me/mobx-route/commit/eb9ebb246546733f8ac3de4692430a16e7fc195a) Thanks [@js2me](https://github.com/js2me)! - support 8.0.0 version of `mobx-view-model`

## 0.14.2

### Patch Changes

- [`cd93a9e`](https://github.com/js2me/mobx-route/commit/cd93a9e7620bb0cbe7c865c4f33f178d796fe193) Thanks [@js2me](https://github.com/js2me)! - update mobx-location-history to 8.1.1

## 0.14.1

### Patch Changes

- [`570d002`](https://github.com/js2me/mobx-route/commit/570d002d654f4b0e8d2a7fa0e1de6dc947890dd5) Thanks [@js2me](https://github.com/js2me)! - [internal] use unified biome config

- [`30ca924`](https://github.com/js2me/mobx-route/commit/30ca924e5e74d3555fee0bb4527b8e4988b3bc39) Thanks [@js2me](https://github.com/js2me)! - update `mobx-location-history` to latest

## 0.14.0

### Minor Changes

- [`39a4a40`](https://github.com/js2me/mobx-route/commit/39a4a40be52464d7adf158d1ffe582ba9ddca2ba) Thanks [@js2me](https://github.com/js2me)! - added `formatLinkHref` global route config option

- [`c4a8336`](https://github.com/js2me/mobx-route/commit/c4a8336ed044723b52a8fa50aec72b0d2fea87d2) Thanks [@js2me](https://github.com/js2me)! - added baseUrl override ability for `createUrl`

## 0.13.0

### Minor Changes

- [`09be673`](https://github.com/js2me/mobx-route/commit/09be6735ab62a8406debde37bdfefd9ac5b085c1) Thanks [@js2me](https://github.com/js2me)! - update `mobx-location-history` to `8.x.x`

## 0.12.2

### Patch Changes

- [`0933b95`](https://github.com/js2me/mobx-route/commit/0933b9543d76a2f87f9c5ee316963920a1ada9b7) Thanks [@js2me](https://github.com/js2me)! - fixed navigation with passed query params in link when `to` is string

## 0.12.1

### Patch Changes

- [`46eab98`](https://github.com/js2me/mobx-route/commit/46eab98fa76cf7a05f2a4152b2f518ff97551c41) Thanks [@js2me](https://github.com/js2me)! - fixed `<Link/>` component (navigation)

## 0.12.0

### Minor Changes

- [`6e7c12c`](https://github.com/js2me/mobx-route/commit/6e7c12c234169eb9b1735652ad32e0212ca2034f) Thanks [@js2me](https://github.com/js2me)! - `createUrl` option for `routeConfig`

## 0.11.0

### Minor Changes

- [`a35efa0`](https://github.com/js2me/mobx-route/commit/a35efa0384bb17528cc163dc88ee22fee484359f) Thanks [@js2me](https://github.com/js2me)! - ability to customize url before route open/ creating url (`createUrl` param)

## 0.10.2

### Patch Changes

- [`e07c69d`](https://github.com/js2me/mobx-route/commit/e07c69de568fd0145504c1f52670163b1079d317) Thanks [@js2me](https://github.com/js2me)! - fixed output params typings in extended route (receive typings from parent)

## 0.10.1

### Patch Changes

- [`79df550`](https://github.com/js2me/mobx-route/commit/79df55031aaebd38e30ee00df6674421ab349bdd) Thanks [@js2me](https://github.com/js2me)! - fixed `extend()` method with transfer input param typings

## 0.10.0

### Minor Changes

- [`3405fc8`](https://github.com/js2me/mobx-route/commit/3405fc8aae294338b0efe2d25ccb5f432fda6896) Thanks [@js2me](https://github.com/js2me)! - added docs for `mergeQuery` feature

### Patch Changes

- [`e065e8e`](https://github.com/js2me/mobx-route/commit/e065e8e5eaaa2306aedd5f2504ad271d4e35ce3b) Thanks [@js2me](https://github.com/js2me)! - fixed building url for link component with mergeQuery option

## 0.9.1

### Patch Changes

- [`fc47412`](https://github.com/js2me/mobx-route/commit/fc4741200e0a1376e70db59173bfdf853adacdff) Thanks [@js2me](https://github.com/js2me)! - fixed `mergeQuery` option use in Link react component

- [`76e6b1e`](https://github.com/js2me/mobx-route/commit/76e6b1e10a6e1d89cab2362ebaee08f12308b695) Thanks [@js2me](https://github.com/js2me)! - fixed mergeQuery option behaviour

## 0.9.0

### Minor Changes

- [`9e8dc8e`](https://github.com/js2me/mobx-route/commit/9e8dc8ed88a79bad25f0f06a40abb37bc5ab4a85) Thanks [@js2me](https://github.com/js2me)! - added `mergeQuery` feature to merge existed query with new one

## 0.8.1

### Patch Changes

- [`417f9ab`](https://github.com/js2me/mobx-route/commit/417f9ab6925f71069e6cef01d1dd80ba0c8ae7d8) Thanks [@js2me](https://github.com/js2me)! - fixed `Link` component (external navigation with target)

## 0.8.0

### Minor Changes

- [`c317d9d`](https://github.com/js2me/mobx-route/commit/c317d9dcff60b88d46516afedd10aacd8ee0315d) Thanks [@js2me](https://github.com/js2me)! - [internal] migration from eslint to biome

- [`c317d9d`](https://github.com/js2me/mobx-route/commit/c317d9dcff60b88d46516afedd10aacd8ee0315d) Thanks [@js2me](https://github.com/js2me)! - fixed `RouteViewGroup` typings (bug after support React 19)

## 0.7.0

### Minor Changes

- [`1e48cb5`](https://github.com/js2me/mobx-route/commit/1e48cb51106fdb1e4c5154f79d1a19bf5e838bab) Thanks [@js2me](https://github.com/js2me)! - support `mobx-view-model` `7.x` version

- [`68fa58b`](https://github.com/js2me/mobx-route/commit/68fa58b81ce1b6edde299dccfcbeb69dd32b8f63) Thanks [@js2me](https://github.com/js2me)! - fix react 19 version usage typings
