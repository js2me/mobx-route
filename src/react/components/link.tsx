import { observer } from 'mobx-react-lite';
import {
  type AnyRoute,
  buildSearchString,
  type InputPathParams,
  parseSearchString,
  type RouteNavigateParams,
  routeConfig,
} from 'mobx-route';
import {
  type AnchorHTMLAttributes,
  cloneElement,
  forwardRef,
  isValidElement,
  type MouseEvent,
  useMemo,
  useRef,
} from 'react';
import { isShallowEqual } from 'yummies/data';
import type { Maybe } from 'yummies/types';
import type { ParamsProp } from '../route-props.js';

interface LinkAnchorProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  asChild?: boolean;
}

type LinkPathRouteProps<TRoute extends AnyRoute> = {
  to: TRoute;
} & ParamsProp<InputPathParams<TRoute['pathDeclaration']>>;

type LinkSimpleRouteProps = { to: string } | { href: Maybe<string> };

export type LinkProps<TRoute extends AnyRoute> = LinkAnchorProps &
  RouteNavigateParams &
  (LinkPathRouteProps<TRoute> | LinkSimpleRouteProps);

type LinkComponentType = <TRoute extends AnyRoute>(
  props: LinkProps<TRoute>,
) => React.ReactNode;

export const Link = observer(
  forwardRef<
    HTMLAnchorElement,
    LinkAnchorProps &
      RouteNavigateParams & {
        params?: any;
        to: string | AnyRoute;
        href: string;
      }
  >((props, ref) => {
    const {
      to,
      href: outerHref,
      mergeQuery,
      asChild,
      children,
      params,
      query,
      replace,
      state,
      ...anchor
    } = props;

    const newTab = anchor.target === '_blank' || anchor.target === 'blank';
    const queryDataRef = useRef(query);

    if (!isShallowEqual(queryDataRef.current, query)) {
      queryDataRef.current = query;
    }

    const href = useMemo(() => {
      const cfg = routeConfig.get();
      let url = outerHref || '';
      if (!url && to) {
        if (typeof to === 'string') {
          const [path, ...search] = to.split('?');
          url =
            path +
            buildSearchString({
              ...((mergeQuery ?? cfg.mergeQuery) ? cfg.queryParams.data : {}),
              ...parseSearchString(search.join('?')),
              ...query,
            });
        } else {
          url = to.createUrl(params, query, mergeQuery);
        }
      }
      return cfg.formatLinkHref?.(url) ?? url;
    }, [mergeQuery, replace, state, outerHref, to, queryDataRef.current]);

    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
      if (
        newTab ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        event.button !== 0
      )
        return;

      anchor.onClick?.(event);

      if (event.defaultPrevented || /^https?:\/\//.test(href)) return;
      event.preventDefault();
      routeConfig.get().history[replace ? 'replace' : 'push'](href, state);
    };

    const anchorProps = {
      ...anchor,
      href,
      onClick: handleClick,
      rel: anchor.rel ?? (newTab ? 'noopener noreferrer' : undefined),
    };

    return asChild && isValidElement(children) ? (
      cloneElement(children, anchorProps)
    ) : (
      <a {...anchorProps} ref={ref}>
        {children}
      </a>
    );
  }),
) as unknown as LinkComponentType;
