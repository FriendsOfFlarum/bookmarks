import app from 'flarum/forum/app';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import BookmarksPageHero from '../../../../src/forum/components/BookmarksPageHero';

beforeAll(() => {
  bootstrapForum();
  app.boot();
  app.translator.addTranslations({
    'fof-bookmarks.forum.page.hero.subtitle': 'Both bookmark types',
    'fof-bookmarks.forum.page.hero.subtitle_discussions': 'Discussions only',
    'fof-bookmarks.forum.page.hero.subtitle_posts': 'Posts only',
  });
});

describe.each([
  { when: 'both bookmark types are enabled', discussionsEnabled: true, postsEnabled: true, key: 'fof-bookmarks.forum.page.hero.subtitle' },
  { when: 'post bookmarks are disabled', discussionsEnabled: true, postsEnabled: false, key: 'fof-bookmarks.forum.page.hero.subtitle_discussions' },
  { when: 'discussion bookmarks are disabled', discussionsEnabled: false, postsEnabled: true, key: 'fof-bookmarks.forum.page.hero.subtitle_posts' },
  {
    when: 'both bookmark types are disabled',
    discussionsEnabled: false,
    postsEnabled: false,
    key: 'fof-bookmarks.forum.page.hero.subtitle_discussions',
  },
])('when $when', ({ discussionsEnabled, postsEnabled, key }) => {
  it(`uses the ${key} translation`, () => {
    app.forum.pushAttributes({ 'fof-bookmarks.discussionBookmarks': discussionsEnabled, 'fof-bookmarks.postBookmarks': postsEnabled });

    expect(new BookmarksPageHero().subtitle()).toStrictEqual(app.translator.trans(key));
  });
});
