import { fireEvent, render } from '@testing-library/react';
import { createMemoryHistory } from 'mobx-location-history';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routeConfig } from '../../core/index.js';
import { Link } from './link.js';

describe('<Link />', () => {
  let history: ReturnType<typeof createMemoryHistory>;

  beforeEach(() => {
    history = createMemoryHistory({ initialEntries: ['/?page=1&lang=en'] });
    vi.spyOn(history, 'push');
    vi.spyOn(history, 'replace');
    routeConfig.update({ history });
  });

  afterEach(() => {
    routeConfig.get().queryParams.destroy();
    history.destroy();
    routeConfig.unset();
  });

  it('should intercept non-http links and use history push', () => {
    const screen = render(
      <Link href="/app/profile" state={null}>
        Go local
      </Link>,
    );

    fireEvent.click(screen.getByText('Go local'));

    expect(history.push).toHaveBeenCalledWith('/app/profile', null);
  });

  it('merges the current query, URL and props in order and replaces with state', () => {
    routeConfig.update({
      formatLinkHref: (url) => `/app${url}`,
    });
    const screen = render(
      <Link
        to="/users?page=2&sort=asc"
        mergeQuery
        query={{ sort: 'desc' }}
        replace
        state="list"
        asChild
      >
        <a href="/users">Users</a>
      </Link>,
    );
    const link = screen.getByText('Users');
    const url = '/app/users?page=2&lang=en&sort=desc';
    expect(link.getAttribute('href')).toBe(url);
    fireEvent.click(link);
    expect(history.replace).toHaveBeenCalledExactlyOnceWith(url, 'list');
  });

  it('updates the href and leaves new tabs to the browser', () => {
    const view = (page: number) => (
      <Link target="_blank" to="/items" query={{ page }}>
        Items
      </Link>
    );
    const screen = render(view(1));
    const link = screen.getByText('Items');
    expect(link.getAttribute('href')).toBe('/items?page=1');
    screen.rerender(view(2));
    expect(link.getAttribute('href')).toBe('/items?page=2');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    fireEvent.click(link);
    expect(history.push).not.toHaveBeenCalled();
  });

  it('keeps ordinary anchor behavior when a click is cancelled', () => {
    const screen = render(
      <Link href="/cancel" onClick={(event) => event.preventDefault()}>
        Cancel
      </Link>,
    );
    fireEvent.click(screen.getByText('Cancel'));
    expect(history.push).not.toHaveBeenCalled();
    expect(history.replace).not.toHaveBeenCalled();
  });
});
