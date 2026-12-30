import app from 'flarum/forum/app';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import { jest } from '@jest/globals';
import Discussion from 'flarum/common/models/Discussion';
import mapRoutes from 'flarum/common/utils/mapRoutes';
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

  it('lets an extension replace the tab bar', () => {
    jest.spyOn(BookmarksPage.prototype, 'toolbar').mockReturnValue(m('.CustomTabs'));

    expect(render(undefined, { discussions: true, posts: true })).toHaveElement('.CustomTabs');
    expect(render(undefined, { discussions: true, posts: false })).not.toHaveElement('.CustomTabs');
  });

  it.each([
    ['both tabs', { discussions: true, posts: true }, ['discussions', 'posts']],
    ['only the discussions', { discussions: true, posts: false }, ['discussions']],
    ['only the posts', { discussions: false, posts: true }, ['posts']],
  ])('enabledTabs() and tabItems() list %s', (_which, types, tabs) => {
    app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': types.discussions, 'fof-bookmarks.postBookmarks': types.posts });
    const page = new BookmarksPage();

    expect(page.enabledTabs()).toEqual(tabs);
    expect(Object.keys(page.tabItems().toObject())).toEqual(tabs);
  });
});

describe('switching tabs through the router', () => {
  const root = document.createElement('div');
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const requestedTypes = () => jest.mocked(app.store.find).mock.calls.map(([type]) => type);
  const activeTab = () => root.querySelector('.IndexPage-toolbar .Button.active')?.getAttribute('href');
  let oninit: jest.SpiedFunction<typeof BookmarksPage.prototype.oninit>;
  let page: BookmarksPage;
  let finishLoading: () => void;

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
    m.route.set('/other');
    await settle();

    oninit = jest.spyOn(BookmarksPage.prototype, 'oninit');
    m.route.set('/bookmarks', null, { state: { key: 1 } });
    await settle();
    page = oninit.mock.contexts[0] as BookmarksPage;
  });

  it('selectTab() keeps the page and the history entry', async () => {
    const entries = window.history.length;

    page.selectTab('posts');
    await settle();

    expect(m.route.get()).toBe('/bookmarks?tab=posts');
    expect(window.location.pathname + window.location.search).toBe('/bookmarks?tab=posts');
    expect(app.history.getCurrent().url).toBe('/bookmarks?tab=posts');
    expect(activeTab()).toBe('/bookmarks?tab=posts');
    expect(root.querySelector('.PostList')).not.toBeNull();
    expect(oninit).toHaveBeenCalledTimes(1);
    expect(window.history.length).toBe(entries);
    expect(window.history.state).toEqual({ key: 1 });
  });

  it.each([
    ['with a forced link', { key: 1 }],
    ['without one', null],
  ])('an unforced link opens the discussions again after the page was opened %s', async (_how, state) => {
    m.route.set('/bookmarks', null, { replace: true, state });
    await settle();
    page = oninit.mock.contexts.at(-1) as BookmarksPage;
    page.selectTab('posts');
    await settle();
    expect(activeTab()).toBe('/bookmarks?tab=posts');

    m.route.set('/bookmarks');
    await settle();

    expect(m.route.get()).toBe('/bookmarks');
    expect(activeTab()).toBe('/bookmarks');
    expect(root.querySelector('.DiscussionList')).not.toBeNull();
  });

  it('selectTab() replaces a navigation that is still loading', async () => {
    m.route.set('/slow');
    await settle();
    page.selectTab('posts');
    finishLoading();
    await settle();

    expect(m.route.get()).toBe('/bookmarks?tab=posts');
    expect(window.location.pathname + window.location.search).toBe('/bookmarks?tab=posts');
    expect(activeTab()).toBe('/bookmarks?tab=posts');
  });

  it('selectTab() ignores a tab that is off', async () => {
    app.forum.pushAttributes({ 'fof-bookmarks.postBookmarks': false });

    page.selectTab('posts');
    await settle();

    expect(m.route.get()).toBe('/bookmarks');
    expect(requestedTypes()).toEqual(['discussions']);
  });

  it('loads each list once, even when it is empty', async () => {
    for (const tab of ['posts', 'discussions', 'posts'] as const) {
      page.selectTab(tab);
      await settle();
    }

    expect(requestedTypes()).toEqual(['discussions', 'posts']);
  });

  it('loads a list again when a bookmark in it was removed', async () => {
    const discussion = new Discussion({ type: 'discussions', id: '1', attributes: { bookmarked: true } });
    jest.spyOn(BookmarksPage.prototype, 'content').mockReturnValue(null);
    jest
      .mocked(app.store.find)
      .mockImplementation((async (type: string) => Object.assign(type === 'discussions' ? [discussion] : [], { payload: { data: [] } })) as never);
    m.route.set('/bookmarks', null, { state: { key: 2 } });
    await settle();
    page = oninit.mock.contexts.at(-1) as BookmarksPage;
    jest.mocked(app.store.find).mockClear();

    const reopen = async () => {
      page.selectTab('posts');
      await settle();
      page.selectTab('discussions');
      await settle();
    };

    await reopen();
    expect(requestedTypes()).toEqual(['posts']);

    discussion.pushAttributes({ bookmarked: false });
    await reopen();
    expect(requestedTypes()).toEqual(['posts', 'discussions']);
  });
});
