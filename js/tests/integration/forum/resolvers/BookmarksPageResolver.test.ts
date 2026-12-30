import app from 'flarum/forum/app';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import { jest } from '@jest/globals';
import DefaultResolver from 'flarum/common/resolvers/DefaultResolver';
import extend from '../../../../src/forum/extend';
import BookmarksPage from '../../../../src/forum/pages/BookmarksPage';

beforeAll(() => {
  bootstrapForum();
  app.bootExtensions({ 'fof-bookmarks': { extend } });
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
  const route = app.routes['fof-bookmarks'];

  return new route.resolverClass!(route.component, 'fof-bookmarks').onmatch({}, '/bookmarks', '/bookmarks');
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

  it('leaves the tab out of the page key and remembers the key of a forced link', () => {
    const route = app.routes['fof-bookmarks'];
    const resolver = new route.resolverClass!(route.component, 'fof-bookmarks');
    const param = jest.spyOn(m.route, 'param');
    const key = (params: Record<string, unknown>) => {
      param.mockReturnValue(params as never);
      return resolver.makeKey();
    };

    const unforced = key({});
    expect(key({ tab: 'posts' })).toBe(unforced);
    expect(key({ sort: 'oldest' })).not.toBe(unforced);

    const forced = key({ key: 1 });
    expect(forced).not.toBe(unforced);
    expect(key({ tab: 'posts' })).toBe(forced);
    expect(key({ key: 2 })).not.toBe(forced);
  });
});
