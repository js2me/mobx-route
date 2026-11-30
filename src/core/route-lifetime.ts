export class RouteLifetime {
  #signal?: AbortSignal;
  #disposers: VoidFunction[] | undefined = [];

  constructor(private readonly onDispose: VoidFunction) {}

  get isAborted() {
    return this.#signal?.aborted === true;
  }

  get isInactive() {
    return !this.#disposers || this.isAborted;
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
        for (const source of fallback ? [signal, fallback] : [signal]) {
          source.addEventListener('abort', onAbort, { once: true });
          this.add(() => source.removeEventListener('abort', onAbort));
        }
      }
      setup();
      ready = true;
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  add(disposer: VoidFunction) {
    // A fireImmediately reaction can destroy the route before returning its disposer.
    if (this.#disposers && !this.isAborted) {
      this.#disposers.push(disposer);
    } else {
      disposer();
    }
  }

  dispose() {
    const disposers = this.#disposers;
    if (!disposers) return;
    this.#disposers = undefined;
    try {
      for (const dispose of disposers) dispose();
    } finally {
      this.onDispose();
    }
  }
}
