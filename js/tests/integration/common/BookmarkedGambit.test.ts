import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import app from 'flarum/forum/app';
import extend from '../../../src/common/extend';

beforeAll(() => {
  bootstrapForum();
  app.bootExtensions({ 'fof-bookmarks': { extend } });
  app.boot();
  app.translator.addTranslations({
    'core.lib.gambits.group_keys.is': '是',
    'fof-bookmarks.lib.gambits.bookmarked.key': '已收藏',
  });
});

describe.each(['discussions', 'posts'])('%s on a translated forum', (type) => {
  it('turns the translated gambit into the bookmarked filter', () => {
    expect(app.search.gambits.apply(type, { q: '是:已收藏' })).toStrictEqual({ q: '', bookmarked: true });
  });

  it('still turns the English is:bookmarked into the bookmarked filter', () => {
    expect(app.search.gambits.apply(type, { q: 'is:bookmarked' })).toStrictEqual({ q: '', bookmarked: true });
  });

  it('still turns the negated English -is:bookmarked into the negated filter', () => {
    expect(app.search.gambits.apply(type, { q: '-is:bookmarked' })).toStrictEqual({ q: '', '-bookmarked': true });
  });
});

describe.each([
  ['discussions', 'fof-bookmarks.discussionBookmarks', 'fof-bookmarks.postBookmarks'],
  ['posts', 'fof-bookmarks.postBookmarks', 'fof-bookmarks.discussionBookmarks'],
])('with %s bookmarks turned off', (type, offSetting, onSetting) => {
  beforeEach(() => app.forum.pushAttributes({ [offSetting]: false, [onSetting]: true }));

  it('still turns is:bookmarked into the bookmarked filter', () => {
    expect(app.search.gambits.apply(type, { q: 'is:bookmarked' })).toStrictEqual({ q: '', bookmarked: true });
  });
});
