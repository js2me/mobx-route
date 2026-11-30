export class RouteLifetime {
  #signal?: AbortSignal;
  #disposed = false;
  #removeAbortListeners?: VoidFunction;
  #stopActivation?: VoidFunction;
  #stopUpdates?: VoidFunction;

  constructor(private readonly onDispose: VoidFunction) {}

  get isAborted() {
    return this.#signal?.aborted === true;
  }

  get isInactive() {
    return this.#disposed || this.isAborted;
  }

  initialize(
    signal: AbortSignal | undefined,
    destroy: VoidFunction,
    setup: VoidFunction,
  ) {
    this.#signal = signal;
    let ready = false;
    try {
      if (this.isAborted) {
        this.dispose();
      } else if (signal) {
        const onAbort = () => {
          try {
            // A subclass's destroy() may depend on fields not set during base setup.
            if (ready) destroy();
          } finally {
            this.dispose();
          }
        };
        // Preserve source-listener ordering, with a fallback if propagation is stopped.
        const Signal = signal.constructor as typeof AbortSignal;
        const fallback = Signal.any?.([signal]);
        this.#removeAbortListeners = () => {
          signal.removeEventListener('abort', onAbort);
          fallback?.removeEventListener('abort', onAbort);
        };
        signal.addEventListener('abort', onAbort, { once: true });
        fallback?.addEventListener('abort', onAbort, { once: true });
      }
      setup();
      ready = true;
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  trackReaction(kind: 'activation' | 'updates', dispose: VoidFunction) {
    // A fireImmediately reaction can destroy the route before returning its disposer.
    if (this.isInactive) {
      dispose();
    } else if (kind === 'activation') {
      this.#stopActivation = dispose;
    } else {
      this.#stopUpdates = dispose;
    }
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;

    const removeAbortListeners = this.#removeAbortListeners;
    const stopActivation = this.#stopActivation;
    const stopUpdates = this.#stopUpdates;
    this.#removeAbortListeners = undefined;
    this.#stopActivation = undefined;
    this.#stopUpdates = undefined;

    try {
      removeAbortListeners?.();
      stopActivation?.();
      stopUpdates?.();
    } finally {
      this.onDispose();
    }
  }
}
