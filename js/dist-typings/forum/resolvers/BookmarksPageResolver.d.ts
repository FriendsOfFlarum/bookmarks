import DefaultResolver from 'flarum/common/resolvers/DefaultResolver';
import type { IPageAttrs } from 'flarum/common/components/Page';
import type BookmarksPage from '../pages/BookmarksPage';
export default class BookmarksPageResolver extends DefaultResolver<IPageAttrs, BookmarksPage> {
    onmatch(args: {}, requestedPath: string, route: string): Promise<import("flarum/common/Application").NewComponent<BookmarksPage>>;
}
