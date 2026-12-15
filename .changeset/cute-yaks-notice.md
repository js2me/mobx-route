---
"mobx-route": patch
---

Preserve the current history entry when `beforeOpen` accepts a matched route. Routes with a `baseUrl` now keep nested paths, query parameters, anchors and the forward history after Back.
