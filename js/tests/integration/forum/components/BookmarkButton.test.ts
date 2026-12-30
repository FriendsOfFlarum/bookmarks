import { jest } from '@jest/globals';
import mq from 'mithril-query';
import app from 'flarum/forum/app';
import AlertManager from 'flarum/common/components/AlertManager';
import type Post from 'flarum/common/models/Post';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import BookmarkButton from '../../../../src/forum/components/BookmarkButton';

beforeAll(() => {
  bootstrapForum();
  app.boot();
  app.translator.addTranslations({
    'fof-bookmarks.forum.alert.added': 'Bookmark added!',
    'fof-bookmarks.forum.alert.removed': 'Bookmark removed!',
    'fof-bookmarks.forum.alert.show_bookmarks': 'Go to bookmarks',
  });
});

beforeEach(() => jest.useFakeTimers());

afterEach(() => {
  jest.useRealTimers();
  app.alerts.clear();
});

describe.each([
  { page: 'a discussion', routeName: 'discussion', hasLink: true },
  { page: 'the bookmarks page', routeName: 'fof-bookmarks', hasLink: false },
])('on $page', ({ routeName, hasLink }) => {
  it.each([
    { action: 'adding', bookmarked: false, message: 'Bookmark added!' },
    { action: 'removing', bookmarked: true, message: 'Bookmark removed!' },
  ])('dismisses only its own alert 5 seconds after $action a bookmark', async ({ bookmarked, message }) => {
    app.current.set('routeName', routeName);
    app.alerts.show({ type: 'error' }, 'Another alert');

    const subject = { bookmarked: () => bookmarked, save: () => Promise.resolve() } as unknown as Post;
    const alerts = mq(AlertManager, { state: app.alerts });

    mq(BookmarkButton, { subject, labels: 'postButton', alert: true }).click('button');
    await jest.advanceTimersByTimeAsync(4999);
    alerts.redraw();

    expect(alerts).toContainRaw(message);
    expect(alerts.contains('Go to bookmarks')).toBe(hasLink);

    await jest.advanceTimersByTimeAsync(1);
    alerts.redraw();

    expect(alerts).not.toContainRaw(message);
    expect(alerts).toContainRaw('Another alert');
  });
});
