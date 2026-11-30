import type { IPageAttrs } from 'flarum/common/components/Page';
import DefaultResolver from 'flarum/common/resolvers/DefaultResolver';
import app from 'flarum/forum/app';
import type BookmarksPage from '../pages/BookmarksPage';
import { discussionBookmarksEnabled, postBookmarksEnabled } from '../../common/utils/bookmarkTypes';

/**
 * Guests have no bookmarks, and with both types turned off there is nothing to list, so
 * the page is never mounted for them.
 */
export default class BookmarksPageResolver extends DefaultResolver<IPageAttrs, BookmarksPage> {
  onmatch(args: {}, requestedPath: string, route: string) {
    if (!app.session.user || (!discussionBookmarksEnabled() && !postBookmarksEnabled())) {
      m.route.set(app.route('index'), null, { replace: true });

      // Mithril discards this match once `route.set()` runs, so it never has to settle.
      return new Promise<never>(() => {});
    }

    return super.onmatch(args, requestedPath, route);
  }
}
