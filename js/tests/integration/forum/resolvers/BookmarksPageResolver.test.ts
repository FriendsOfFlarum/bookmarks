import app from 'flarum/forum/app';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import { jest } from '@jest/globals';
import DefaultResolver from 'flarum/common/resolvers/DefaultResolver';
import BookmarksPage from '../../../../src/forum/pages/BookmarksPage';
import BookmarksPageResolver from '../../../../src/forum/resolvers/BookmarksPageResolver';

beforeAll(() => {
  bootstrapForum();
  app.boot();
  m.route.prefix = '';
  app.forum.pushAttributes({ basePath: '' });
});

let user: typeof app.session.user;
let routeSet: jest.SpiedFunction<typeof m.route.set>;
let defaultOnmatch: jest.SpiedFunction<typeof DefaultResolver.prototype.onmatch>;

beforeEach(() => {
  user = app.session.user;
  routeSet = jest.spyOn(m.route, 'set').mockImplementation(() => {});
  defaultOnmatch = jest.spyOn(DefaultResolver.prototype, 'onmatch');
  app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': true, 'fof-bookmarks.postBookmarks': true });
});

afterEach(() => {
  app.session.user = user;
  jest.restoreAllMocks();
});

function match() {
  return new BookmarksPageResolver(BookmarksPage, 'fof-bookmarks').onmatch({}, '/bookmarks', '/bookmarks');
}

describe('BookmarksPageResolver', () => {
  it('sends a guest to the index, replacing the history entry', () => {
    app.session.user = null;

    match();

    expect(routeSet).toHaveBeenCalledWith('/all', null, { replace: true });
    expect(defaultOnmatch).not.toHaveBeenCalled();
  });

  it('sends a logged-in user to the index when both bookmark types are off', () => {
    app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': false, 'fof-bookmarks.postBookmarks': false });

    match();

    expect(routeSet).toHaveBeenCalledWith('/all', null, { replace: true });
    expect(defaultOnmatch).not.toHaveBeenCalled();
  });

  it.each([
    ['discussion', 'fof-bookmarks.postBookmarks'],
    ['post', 'fof-bookmarks.discussionBookmarks'],
  ])('opens the page for a logged-in user when only %s bookmarks are on', async (_type, offSetting) => {
    app.forum.pushAttributes({ [offSetting]: false });

    await expect(match()).resolves.toBe(BookmarksPage);
    expect(routeSet).not.toHaveBeenCalled();
    expect(defaultOnmatch).toHaveBeenCalledWith({}, '/bookmarks', '/bookmarks');
  });
});
