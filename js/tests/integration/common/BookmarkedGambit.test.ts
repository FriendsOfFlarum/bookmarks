import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import app from 'flarum/forum/app';
import extend from '../../../src/common/extend';

const BOTH_TYPES_ON = {
  'fof-bookmarks.discussionBookmarks': true,
  'fof-bookmarks.postBookmarks': true,
};

beforeAll(() => {
  bootstrapForum();
  app.bootExtensions({ 'fof-bookmarks': { extend } });
  app.boot();
  app.forum.pushAttributes(BOTH_TYPES_ON);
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
  ['discussions', 'posts', 'fof-bookmarks.discussionBookmarks'],
  ['posts', 'discussions', 'fof-bookmarks.postBookmarks'],
])('with %s bookmarks turned off', (type, otherType, setting) => {
  beforeEach(() => app.forum.pushAttributes({ [setting]: false }));
  afterEach(() => app.forum.pushAttributes(BOTH_TYPES_ON));

  it(`leaves is:bookmarked on ${type} as search text`, () => {
    expect(app.search.gambits.apply(type, { q: 'is:bookmarked' })).toStrictEqual({ q: 'is:bookmarked' });
  });

  it(`still turns is:bookmarked on ${otherType} into the bookmarked filter`, () => {
    expect(app.search.gambits.apply(otherType, { q: 'is:bookmarked' })).toStrictEqual({ q: '', bookmarked: true });
  });
});
