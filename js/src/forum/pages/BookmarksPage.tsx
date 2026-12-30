import LinkButton from 'flarum/common/components/LinkButton';
import Page, { type IPageAttrs } from 'flarum/common/components/Page';
import type Discussion from 'flarum/common/models/Discussion';
import Post from 'flarum/common/models/Post';
import listItems from 'flarum/common/helpers/listItems';
import ItemList from 'flarum/common/utils/ItemList';
import classList from 'flarum/common/utils/classList';
import extractText from 'flarum/common/utils/extractText';
import app from 'flarum/forum/app';
import DiscussionList from 'flarum/forum/components/DiscussionList';
import IndexSidebar from 'flarum/forum/components/IndexSidebar';
import PageStructure from 'flarum/forum/components/PageStructure';
import PostList from 'flarum/forum/components/PostList';
import DiscussionListState from 'flarum/forum/states/DiscussionListState';
import type Mithril from 'mithril';
import BookmarksPageHero from '../components/BookmarksPageHero';
import BookmarkedPostListState from '../states/BookmarkedPostListState';
import { discussionBookmarksEnabled, postBookmarksEnabled } from '../../common/utils/bookmarkTypes';

export type BookmarksTab = 'discussions' | 'posts';

const TABS: BookmarksTab[] = ['discussions', 'posts'];

const TAB_ICONS: Record<BookmarksTab, string> = {
  discussions: 'far fa-comments',
  posts: 'far fa-comment',
};

/**
 * Discussions reuse core's `DiscussionList` via the `bookmarked` filter, so sorting and
 * pagination behave exactly as they do on the index. Posts use their own list state driven
 * by the same filter on the post searcher.
 */
export default class BookmarksPage extends Page {
  tab: BookmarksTab = 'discussions';
  protected discussions!: DiscussionListState;
  protected posts!: BookmarkedPostListState;

  oninit(vnode: Mithril.Vnode<IPageAttrs, this>): void {
    super.oninit(vnode);

    // The backend exposes a `bookmarked` filter; `is:bookmarked` is only the gambit text
    // the search box translates into it, so the filter is passed directly here.
    //
    // It has to be nested under `filter`: `DiscussionListState.requestParams()` spreads
    // `params.filter` into the request and special-cases only `params.q`, so a top-level
    // key is silently dropped and the list comes back unfiltered.
    this.discussions = new DiscussionListState({ filter: { bookmarked: true } });
    this.posts = new BookmarkedPostListState();

    this.openRequestedTab();

    app.setTitle(extractText(app.translator.trans('fof-bookmarks.forum.page.title')));
  }

  onbeforeupdate(vnode: Mithril.VnodeDOM<IPageAttrs, this>): void {
    super.onbeforeupdate(vnode);

    // `BookmarksPageResolver` keeps the page when only the tab in the URL changes.
    if (this.requestedTab() !== this.tab) {
      // `Page.oninit()` does this when the page is rebuilt.
      app.drawer.hide();
      app.modal.close();
      this.openRequestedTab();
    }
  }

  view(): Mithril.Children {
    // `PageStructure` owns the hero/sidebar/content scaffolding, and `IndexSidebar` renders
    // its own `<nav>` wrapper plus the item classes its children rely on — notably
    // `App-primaryControl` on the "Start a Discussion" button, which positions it. Building
    // that markup by hand here dropped those classes and shifted the button.
    return (
      <PageStructure className="BookmarksPage IndexPage" hero={() => this.hero()} sidebar={() => <IndexSidebar />}>
        {this.enabledTabs().length > 1 && this.toolbar()}
        {this.content()}
      </PageStructure>
    );
  }

  hero(): Mithril.Children {
    return <BookmarksPageHero />;
  }

  /**
   * Holds the tab switcher. Only rendered when more than one tab is enabled.
   */
  toolbar(): Mithril.Children {
    return <div className="IndexPage-toolbar">{this.toolbarItems().toArray()}</div>;
  }

  /**
   * Like `toolbar()`, only rendered when more than one tab is enabled.
   */
  toolbarItems(): ItemList<Mithril.Children> {
    const items = new ItemList<Mithril.Children>();

    items.add('tabs', <ul className="IndexPage-toolbar-view">{listItems(this.tabItems().toArray())}</ul>, 100);

    return items;
  }

  /**
   * The tabs whose bookmark type is on. Only the two built-in tabs are supported.
   */
  enabledTabs(): BookmarksTab[] {
    return TABS.filter((tab) => (tab === 'discussions' ? discussionBookmarksEnabled() : postBookmarksEnabled()));
  }

  tabItems(): ItemList<Mithril.Children> {
    const items = new ItemList<Mithril.Children>();

    this.enabledTabs().forEach((tab, index) => {
      const active = this.tab === tab;

      items.add(
        tab,
        // `Button` styles are opt-in: core's Button applies no class of its own, and the
        // toolbar list this sits in does not style its children the way `sideNav` does.
        //
        // The `active` attr drives LinkButton's own bookkeeping, while core's Button LESS
        // styles the `active` *class*, so both are set.
        <LinkButton className={classList('Button', { active })} href={this.tabHref(tab)} active={active} icon={TAB_ICONS[tab]}>
          {app.translator.trans(`fof-bookmarks.forum.page.tab.${tab}`)}
        </LinkButton>,
        // Preserve declaration order in the item list.
        100 - index
      );
    });

    return items;
  }

  /**
   * Switches tabs in place: the page is not rebuilt, so lists that are already loaded are
   * kept, and the URL is replaced rather than added to the browser history. A kept list does
   * not notice what was removed in another session.
   */
  selectTab(tab: BookmarksTab): void {
    if (!this.enabledTabs().includes(tab)) return;

    m.route.set(this.tabHref(tab), null, { replace: true });
  }

  tabHref(tab: BookmarksTab): string {
    // `key` comes from the history state, not the URL.
    const { key, tab: current, ...params } = m.route.param() as Record<string, unknown>;

    return app.route('fof-bookmarks', tab === 'discussions' ? params : { ...params, tab });
  }

  /**
   * Both tabs render through core's list components, which already handle the initial
   * loading indicator, the empty placeholder, pagination and the per-item markup.
   */
  content(): Mithril.Children {
    return this.tab === 'discussions' ? <DiscussionList state={this.discussions} /> : <PostList state={this.posts} />;
  }

  protected requestedTab(): BookmarksTab {
    const tabs = this.enabledTabs();
    const requested = m.route.param('tab');

    return tabs.find((tab) => tab === requested) ?? tabs[0];
  }

  protected openRequestedTab(): void {
    this.tab = this.requestedTab();
    this.loadCurrentTab();

    app.history.push('fof-bookmarks', extractText(app.translator.trans('fof-bookmarks.forum.page.title')));
  }

  /**
   * Each list is only fetched when its tab is first opened, so opening the page does not
   * pay for results the user may never look at. It is fetched again when the tab is reopened
   * after a bookmark in it was removed or its content was deleted.
   */
  protected loadCurrentTab(): void {
    const state = this.tab === 'discussions' ? this.discussions : this.posts;

    const pages = state.getPages();
    const outdated = pages.some(({ items }) => items.some((item) => this.isOutdated(item)));

    // A loaded list keeps its page even when it is empty.
    if (state.isInitialLoading() || (pages.length && !outdated)) return;

    state.refresh().then(() => m.redraw());
  }

  protected isOutdated(item: Discussion | Post): boolean {
    if (item.attribute('bookmarked') === false || !app.store.getById(item.data.type!, item.id()!)) return true;

    // Deleting a discussion leaves its posts in the store.
    return item instanceof Post && !item.discussion();
  }
}
