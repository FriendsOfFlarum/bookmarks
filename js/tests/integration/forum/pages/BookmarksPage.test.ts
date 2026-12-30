import app from 'flarum/forum/app';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import { jest } from '@jest/globals';
import type Mithril from 'mithril';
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

function render(
  tab: string | undefined,
  { discussions, posts }: { discussions: boolean; posts: boolean },
  oninit?: (vnode: Mithril.Vnode<{}, BookmarksPage>) => void
) {
  jest.spyOn(m.route, 'param').mockImplementation(((key?: string) => (key === 'tab' ? tab : undefined)) as typeof m.route.param);
  app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': discussions, 'fof-bookmarks.postBookmarks': posts });

  return mq(BookmarksPage, { oninit });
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

  it('lets an extension replace the tab bar', () => {
    jest.spyOn(BookmarksPage.prototype, 'toolbar').mockReturnValue(m('.CustomTabs'));

    expect(render(undefined, { discussions: true, posts: true })).toHaveElement('.CustomTabs');
    expect(render(undefined, { discussions: true, posts: false })).not.toHaveElement('.CustomTabs');
  });
});

describe('selectTab', () => {
  const both = { discussions: true, posts: true };
  const requestedTypes = () => jest.mocked(app.store.find).mock.calls.map(([type]) => type);
  let instance: BookmarksPage;
  const capture = (vnode: Mithril.Vnode<{}, BookmarksPage>) => {
    instance = vnode.state;
  };

  beforeEach(() => {
    window.history.replaceState({ key: 1 }, '', '/bookmarks');
  });

  it('shows the other list without a new history entry', () => {
    const page = render(undefined, both, capture);
    const entries = window.history.length;

    instance.selectTab('posts');
    page.redraw();

    expect(page).toHaveElement('.PostList');
    expect(page).not.toHaveElement('.DiscussionList');
    expect(page).toHaveElementAttr('.IndexPage-toolbar .Button.active', 'href', '/bookmarks?tab=posts');
    expect(window.location.pathname + window.location.search).toBe('/bookmarks?tab=posts');
    expect(window.history.length).toBe(entries);
    expect(window.history.state).toEqual({ key: 1 });
    expect(app.history.getCurrent().url).toBe('/bookmarks?tab=posts');
  });

  it('loads each list once, even when it is empty', async () => {
    render(undefined, both, capture);
    await new Promise((resolve) => setTimeout(resolve));

    for (const tab of ['posts', 'discussions', 'posts'] as const) {
      instance.selectTab(tab);
      await new Promise((resolve) => setTimeout(resolve));
    }

    expect(requestedTypes()).toEqual(['discussions', 'posts']);
  });

  it('ignores a tab that is off', () => {
    const page = render(undefined, { discussions: true, posts: false }, capture);

    instance.selectTab('posts');
    page.redraw();

    expect(page).toHaveElement('.DiscussionList');
    expect(window.location.search).toBe('');
    expect(requestedTypes()).toEqual(['discussions']);
  });
});
