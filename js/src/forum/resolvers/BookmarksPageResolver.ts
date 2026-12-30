import app from 'flarum/forum/app';
import DefaultResolver from 'flarum/common/resolvers/DefaultResolver';
import { discussionBookmarksEnabled, postBookmarksEnabled } from '../../common/utils/bookmarkTypes';

import type { IPageAttrs } from 'flarum/common/components/Page';
import type BookmarksPage from '../pages/BookmarksPage';

export default class BookmarksPageResolver extends DefaultResolver<IPageAttrs, BookmarksPage> {
  protected forcedKey?: unknown;

  onmatch(args: {}, requestedPath: string, route: string) {
    if (!app.session.user || (!discussionBookmarksEnabled() && !postBookmarksEnabled())) {
      m.route.set(app.route('index'), null, { replace: true });

      // Mithril discards this match once `route.set()` runs, so it never has to settle.
      return new Promise<never>(() => {});
    }

    return super.onmatch(args, requestedPath, route);
  }

  /**
   * Switching tabs (`?tab=`) keeps the page. The default tabs and the sidebar are forced links,
   * whose `key` param rebuilds it. Other links don't carry one, so the last one stays in use.
   */
  makeKey(): string {
    const { tab, key = this.forcedKey, ...params } = m.route.param() as Record<string, unknown>;

    this.forcedKey = key;

    return this.routeName + JSON.stringify({ ...params, key });
  }
}
