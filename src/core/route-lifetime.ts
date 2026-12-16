import { reaction, runInAction } from 'mobx';
import { comparer } from 'yummies/mobx';

export type RouteStatus = 'opening' | 'closed' | 'open-rejected' | 'unknown';
type Subscription = 'abort' | 'activation' | 'updates';

export class RouteLifetime<Status extends string> {
  #signal?: AbortSignal;
  #cleanups?: Partial<Record<Subscription, VoidFunction>> = {};

  constructor(
    private readonly setStatus: (status: Status | 'unknown') => void,
  ) {}

  get isAborted() {
    return this.#signal?.aborted === true;
  }

  get isInactive() {
    return !this.#cleanups || this.isAborted;
  }

  initialize(
    signal: AbortSignal | undefined,
    route: { destroy(): void },
    setup: VoidFunction,
  ) {
    this.#signal = signal;
    let ready = false;
    try {
      if (signal?.aborted) {
        this.dispose();
      } else if (signal) {
        const onAbort = () => {
          try {
            // Subclass fields may not exist yet during base setup.
            if (ready) route.destroy();
          } finally {
            this.dispose();
          }
        };
        // Keep listener order and handle stopped propagation.
        const Signal = signal.constructor as typeof AbortSignal;
        const fallback = Signal.any?.([signal]);
        this.#track('abort', () => {
          signal.removeEventListener('abort', onAbort);
          fallback?.removeEventListener('abort', onAbort);
        });
        signal.addEventListener('abort', onAbort, { once: true });
        fallback?.addEventListener('abort', onAbort, { once: true });
      }
      setup();
      ready = true;
    } finally {
      if (!ready) this.dispose();
    }
  }

  activate<T>(
    read: () => T,
    onChange: (value: T, previous: T | undefined) => void,
  ) {
    if (this.isInactive) return;
    this.#track(
      'activation',
      reaction(read, onChange, { fireImmediately: true }),
    );
  }

  watchUpdates(read: () => unknown, notify: VoidFunction) {
    if (this.isInactive) return;
    this.#track(
      'updates',
      reaction(
        read,
        (current, previous) => {
          if (current !== undefined && previous !== undefined) notify();
        },
        { equals: comparer.structural },
      ),
    );
  }

  #track(name: Subscription, stop: VoidFunction) {
    // The initial reaction can destroy the route before returning its disposer.
    if (this.isInactive) stop();
    else this.#cleanups![name] = stop;
  }

  transition(status: Status | 'unknown') {
    if (this.isInactive) return false;
    runInAction(() => this.setStatus(status));
    // An observer can dispose the route during the write.
    return !this.isInactive;
  }

  dispose() {
    const cleanups = this.#cleanups;
    if (!cleanups) return;
    this.#cleanups = undefined;
    try {
      // A checker added later still releases its dependencies before the query.
      cleanups.abort?.();
      cleanups.activation?.();
      cleanups.updates?.();
    } finally {
      runInAction(() => this.setStatus('unknown'));
    }
  }
}
