import app from 'flarum/forum/app';
import Hero, { type IHeroAttrs } from 'flarum/forum/components/Hero';
import Icon from 'flarum/common/components/Icon';
import ItemList from 'flarum/common/utils/ItemList';
import type Mithril from 'mithril';
import { discussionBookmarksEnabled, postBookmarksEnabled } from '../../common/utils/bookmarkTypes';

export interface IBookmarksPageHeroAttrs extends IHeroAttrs {}

export default class BookmarksPageHero<CustomAttrs extends IBookmarksPageHeroAttrs = IBookmarksPageHeroAttrs> extends Hero<CustomAttrs> {
  className(): string {
    return 'BookmarksPageHero';
  }

  bodyItems(): ItemList<Mithril.Children> {
    const items = new ItemList<Mithril.Children>();

    items.add('content', <div className="containerNarrow">{this.contentItems().toArray()}</div>, 80);

    return items;
  }

  contentItems(): ItemList<Mithril.Children> {
    const items = new ItemList<Mithril.Children>();

    items.add(
      'title',
      <h1 className="Hero-title">
        <Icon name="fas fa-bookmark" /> {app.translator.trans('fof-bookmarks.forum.page.hero.title')}
      </h1>,
      100
    );

    items.add('subtitle', <div className="Hero-subtitle">{this.subtitle()}</div>, 90);

    return items;
  }

  subtitle(): Mithril.Children {
    switch (true) {
      case !postBookmarksEnabled():
        return app.translator.trans('fof-bookmarks.forum.page.hero.subtitle_discussions');
      case !discussionBookmarksEnabled():
        return app.translator.trans('fof-bookmarks.forum.page.hero.subtitle_posts');
      default:
        return app.translator.trans('fof-bookmarks.forum.page.hero.subtitle');
    }
  }
}
