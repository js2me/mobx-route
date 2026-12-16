import type { History } from 'mobx-location-history';
import { vi } from 'vitest';

export const mockHistory = <THistory extends History>(history: THistory) => {
  const push = vi.fn(history.push.bind(history));
  const replace = vi.fn(history.replace.bind(history));
  return Object.assign(history, {
    push,
    replace,
    resetMock() {
      push.mockReset();
      replace.mockReset();
    },
  });
};
