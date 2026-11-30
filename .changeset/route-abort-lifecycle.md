---
"mobx-route": patch
---

Aborting the signal destroys path and virtual routes without changing the URL or running further lifecycle hooks, including when the signal is aborted during route creation. Destroying a route manually removes its abort listener and cancels automatic closing. An explicit virtual route `close()` already in progress can still finish after manual destruction unless the signal is also aborted.
