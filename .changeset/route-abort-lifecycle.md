---
"mobx-route": patch
---

Destroying a route manually removes its abort listener. Aborting the signal destroys path and virtual routes without changing the URL or running close hooks. This also works if the signal is aborted during route creation.
