import app from 'flarum/forum/app';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import { jest } from '@jest/globals';
import { extend as extendMethod } from 'flarum/common/extend';
import mq from 'mithril-query';
import extend from '../../../../src/forum/extend';
import BookmarksPage from '../../../../src/forum/pages/BookmarksPage';

beforeAll(() => {
  bootstrapForum();
  app.bootExtensions({ 'fof-bookmarks': { extend } });
  app.boot();
  m.route.prefix = '';
  app.forum.pushAttributes({ basePath: '' });
});

beforeEach(() => {
  jest.spyOn(app.store, 'find').mockResolvedValue(Object.assign([], { payload: { data: [] } }));
});

afterEach(() => {
  jest.restoreAllMocks();
});

function render(tab: string | undefined, { discussions, posts }: { discussions: boolean; posts: boolean }) {
  jest.spyOn(m.route, 'param').mockImplementation(((key?: string) => (key === 'tab' ? tab : undefined)) as typeof m.route.param);
  app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': discussions, 'fof-bookmarks.postBookmarks': posts });

  return mq(BookmarksPage, {});
}

describe('BookmarksPage', () => {
  it('falls back to the discussions list when ?tab=posts names a type that is off', () => {
    const page = render('posts', { discussions: true, posts: false });

    expect(page).toHaveElement('.DiscussionList');
    expect(page).not.toHaveElement('.PostList');
  });

  it.each([undefined, 'discussions'])('falls back to the posts list when tab is %s and discussion bookmarks are off', (tab) => {
    const page = render(tab, { discussions: false, posts: true });

    expect(page).toHaveElement('.PostList');
    expect(page).not.toHaveElement('.DiscussionList');
  });

  it.each([
    ['discussion', { discussions: true, posts: false }],
    ['post', { discussions: false, posts: true }],
  ])('hides the tab bar when only %s bookmarks are on', (_type, types) => {
    expect(render(undefined, types)).not.toHaveElement('.IndexPage-toolbar');
  });

  it('shows the tab bar with the requested tab active when both types are on', () => {
    const page = render('posts', { discussions: true, posts: true });

    expect(page).toHaveElement('.IndexPage-toolbar');
    expect(page).toHaveElementAttr('.IndexPage-toolbar .Button.active', 'href', '/bookmarks?tab=posts');
    expect(page).toHaveElement('.PostList');
  });

  it('lets an extension replace the tabs and switch them in place', () => {
    // Lets `restoreAllMocks()` undo the `extend()`.
    jest.spyOn(BookmarksPage.prototype, 'toolbarItems');
    extendMethod(BookmarksPage.prototype, 'toolbarItems', function (items) {
      items.setContent('tabs', m('button.CustomTabs', { onclick: () => this.selectTab('posts') }));
    });

    const page = render(undefined, { discussions: true, posts: true });
    const entries = window.history.length;

    expect(page).not.toHaveElement('.IndexPage-toolbar-view');
    page.click('.CustomTabs');

    expect(page).toHaveElement('.PostList');
    expect(window.location.pathname + window.location.search).toBe('/bookmarks?tab=posts');
    expect(app.history.getCurrent().url).toBe('/bookmarks?tab=posts');
    expect(window.history.length).toBe(entries);
  });
});
