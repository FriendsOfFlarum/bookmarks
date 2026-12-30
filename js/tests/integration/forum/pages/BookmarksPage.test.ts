import app from 'flarum/forum/app';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import { jest } from '@jest/globals';
import { extend as extendMethod } from 'flarum/common/extend';
import type Discussion from 'flarum/common/models/Discussion';
import type Post from 'flarum/common/models/Post';
import mapRoutes from 'flarum/common/utils/mapRoutes';
import CommentPost from 'flarum/forum/components/CommentPost';
import DiscussionListItem from 'flarum/forum/components/DiscussionListItem';
import mq from 'mithril-query';
import extend from '../../../../src/forum/extend';
import BookmarksPage from '../../../../src/forum/pages/BookmarksPage';

// Leaves room for `waitFor()` on a slow machine.
jest.setTimeout(30_000);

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
  jest.spyOn(m.route, 'param').mockImplementation(((key?: string) => (key ? { tab }[key] : { tab })) as typeof m.route.param);
  app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': discussions, 'fof-bookmarks.postBookmarks': posts });

  return mq(BookmarksPage);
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

  it('lets an extension replace the tabs and add toolbar items', () => {
    // Restores the method that `extend()` replaces.
    jest.spyOn(BookmarksPage.prototype, 'toolbarItems');
    extendMethod(BookmarksPage.prototype, 'toolbarItems', (items) => {
      items.setContent('tabs', m('.CustomTabs'));
      items.add('extra', m('.Extra'));
    });

    const page = render(undefined, { discussions: true, posts: true });

    expect(page).toHaveElement('.IndexPage-toolbar > .CustomTabs + .Extra');
    expect(page).not.toHaveElement('.IndexPage-toolbar-view');
    expect(render(undefined, { discussions: true, posts: false })).not.toHaveElement('.CustomTabs');
  });

  it.each([
    ['both tabs', { discussions: true, posts: true }, ['discussions', 'posts']],
    ['only the discussions', { discussions: true, posts: false }, ['discussions']],
    ['only the posts', { discussions: false, posts: true }, ['posts']],
  ])('enabledTabs() and tabItems() list %s', (_which, types, tabs) => {
    app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': types.discussions, 'fof-bookmarks.postBookmarks': types.posts });
    jest.spyOn(m.route, 'param').mockReturnValue({} as never);
    const page = new BookmarksPage();

    expect(page.enabledTabs()).toEqual(tabs);
    expect(Object.keys(page.tabItems().toObject())).toEqual(tabs);
  });
});

describe('switching tabs through the router', () => {
  const root = document.createElement('div');
  const requestedTypes = () => jest.mocked(app.store.find).mock.calls.map(([type]) => type);
  const activeTab = () => root.querySelector('.IndexPage-toolbar .Button.active')?.getAttribute('href');
  let oninit: jest.SpiedFunction<typeof BookmarksPage.prototype.oninit>;
  let page: BookmarksPage;
  let finishLoading: (() => void) | undefined;

  async function waitFor(check: () => void) {
    const end = Date.now() + 10_000;

    for (;;) {
      try {
        return check();
      } catch (error) {
        if (Date.now() > end) throw error;
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    }
  }

  const showsTab = (href: string) => waitFor(() => expect(activeTab()).toBe(href));

  async function openPage(path = '/bookmarks') {
    m.route.set('/other');
    await waitFor(() => expect(root.querySelector('.Other')).not.toBeNull());

    oninit = jest.spyOn(BookmarksPage.prototype, 'oninit').mockClear();
    jest.mocked(app.store.find).mockClear();
    m.route.set(path, null, { state: { key: 1 } });
    await waitFor(() => expect(root.querySelector('.DiscussionList')).not.toBeNull());
    page = oninit.mock.contexts[0] as BookmarksPage;
  }

  beforeAll(() => {
    const other = { view: () => m('.Other') };

    m.route(root, '/other', {
      ...mapRoutes({ 'fof-bookmarks': app.routes['fof-bookmarks'] }),
      '/other': other,
      '/slow': { onmatch: () => new Promise<typeof other>((resolve) => (finishLoading = () => resolve(other))) },
    });
  });

  afterAll(() => {
    m.mount(root, null);
  });

  beforeEach(async () => {
    app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': true, 'fof-bookmarks.postBookmarks': true });
    await openPage();
  });

  it('selectTab() keeps the page and the history entry', async () => {
    const entries = window.history.length;

    page.selectTab('posts');
    await showsTab('/bookmarks?tab=posts');

    expect(m.route.get()).toBe('/bookmarks?tab=posts');
    expect(window.location.pathname + window.location.search).toBe('/bookmarks?tab=posts');
    expect(app.history.getCurrent().url).toBe('/bookmarks?tab=posts');
    expect(root.querySelector('.PostList')).not.toBeNull();
    expect(oninit).toHaveBeenCalledTimes(1);
    expect(window.history.length).toBe(entries);
  });

  it('only a forced link rebuilds the page', async () => {
    const hideDrawer = jest.spyOn(app.drawer, 'hide');
    const closeModal = jest.spyOn(app.modal, 'close');

    m.route.set('/bookmarks?tab=posts');
    await showsTab('/bookmarks?tab=posts');
    expect(hideDrawer).toHaveBeenCalledTimes(1);
    expect(closeModal).toHaveBeenCalledTimes(1);

    m.route.set('/bookmarks');
    await showsTab('/bookmarks');

    expect(root.querySelector('.DiscussionList')).not.toBeNull();
    expect(oninit).toHaveBeenCalledTimes(1);

    m.route.set('/bookmarks?tab=posts', null, { state: { key: 2 } });
    await showsTab('/bookmarks?tab=posts');

    expect(oninit).toHaveBeenCalledTimes(2);
  });

  it('selectTab() replaces a navigation that is still loading and keeps the page', async () => {
    finishLoading = undefined;
    m.route.set('/slow');
    await waitFor(() => expect(finishLoading).toBeDefined());
    page.selectTab('posts');
    finishLoading!();
    await showsTab('/bookmarks?tab=posts');

    expect(m.route.get()).toBe('/bookmarks?tab=posts');
    expect(window.location.pathname + window.location.search).toBe('/bookmarks?tab=posts');
    expect(oninit).toHaveBeenCalledTimes(1);
  });

  it('selectTab() keeps the other URL params', async () => {
    await openPage('/bookmarks?sort=oldest');

    page.selectTab('posts');
    await showsTab('/bookmarks?sort=oldest&tab=posts');
    expect(m.route.get()).toBe('/bookmarks?sort=oldest&tab=posts');

    page.selectTab('discussions');
    await showsTab('/bookmarks?sort=oldest');
    expect(m.route.get()).toBe('/bookmarks?sort=oldest');
    expect(oninit).toHaveBeenCalledTimes(1);
  });

  it('selectTab() ignores a tab that is off', () => {
    app.forum.pushAttributes({ 'fof-bookmarks.postBookmarks': false });
    const routeSet = jest.spyOn(m.route, 'set');

    page.selectTab('posts');

    expect(routeSet).not.toHaveBeenCalled();
  });

  it('loads each list once, even when it is empty', async () => {
    for (const tab of ['posts', 'discussions', 'posts'] as const) {
      page.selectTab(tab);
      await showsTab(page.tabHref(tab));
    }

    expect(requestedTypes()).toEqual(['discussions', 'posts']);
  });

  it.each([
    ['discussions', 'a bookmark in it was removed', (discussion: Discussion) => discussion.pushAttributes({ bookmarked: false })],
    ['discussions', 'a discussion was deleted', (discussion: Discussion) => app.store.remove(discussion)],
    ['posts', 'a post was deleted', (_discussion: Discussion, post: Post) => app.store.remove(post)],
    ['posts', 'the discussion of a post was deleted', (discussion: Discussion) => app.store.remove(discussion)],
  ] as const)('loads the %s again after %s', async (tab, _what, change) => {
    // The jest setup lacks the date plugin that both need.
    jest.spyOn(DiscussionListItem.prototype, 'view').mockImplementation(() => m('.DiscussionListItem'));
    jest.spyOn(CommentPost.prototype, 'view').mockImplementation(() => m('.CommentPost'));
    const discussion = app.store.pushObject<Discussion>({
      type: 'discussions',
      id: '1',
      attributes: { title: 'Saved', slug: '1-saved', bookmarked: true },
    })!;
    const post = app.store.pushObject<Post>({
      type: 'posts',
      id: '1',
      attributes: { number: 1, contentType: 'comment', contentHtml: '<p>Saved</p>', createdAt: '2026-01-01T00:00:00Z', bookmarked: true },
      relationships: { discussion: { data: { type: 'discussions', id: '1' } } },
    })!;
    const lists: Record<string, unknown[]> = { discussions: [discussion], posts: [post] };
    const items = { discussions: '.DiscussionListItem', posts: '.PostListItem' };
    const other = tab === 'posts' ? 'discussions' : 'posts';
    const open = async (name: typeof tab) => {
      page.selectTab(name);
      await showsTab(page.tabHref(name));
    };
    jest.mocked(app.store.find).mockImplementation((async (type: string) => Object.assign([...lists[type]], { payload: { data: [] } })) as never);

    await openPage();
    for (const name of [tab, other] as const) {
      await open(name);
      await waitFor(() => expect(root.querySelector(items[name])).not.toBeNull());
    }
    await open(tab);
    await open(other);
    expect(requestedTypes()).toEqual(['discussions', 'posts']);

    change(discussion, post);
    lists[tab] = [];
    await open(tab);

    expect(requestedTypes()).toEqual(['discussions', 'posts', tab]);
    await waitFor(() => expect(root.querySelector('.Placeholder')).not.toBeNull());
    expect(root.querySelector(items[tab])).toBeNull();
  });
});
