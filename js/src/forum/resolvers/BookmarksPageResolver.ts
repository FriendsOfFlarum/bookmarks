import app from 'flarum/forum/app';
import DefaultResolver from 'flarum/common/resolvers/DefaultResolver';
import { discussionBookmarksEnabled, postBookmarksEnabled } from '../../common/utils/bookmarkTypes';

import type { IPageAttrs } from 'flarum/common/components/Page';
import type BookmarksPage from '../pages/BookmarksPage';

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
