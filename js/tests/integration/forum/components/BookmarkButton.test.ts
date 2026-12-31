import { jest } from '@jest/globals';
import mq from 'mithril-query';
import app from 'flarum/forum/app';
import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import BookmarkButton from '../../../../src/forum/components/BookmarkButton';

beforeAll(() => {
  bootstrapForum();
  app.boot();
});

afterEach(() => jest.useRealTimers());

it.each(['discussion', 'fof-bookmarks'])('dismisses the alert after 10 seconds on the %s page', async (routeName) => {
  jest.useFakeTimers();
  app.current.set('routeName', routeName);

  const subject: any = { bookmarked: () => false, save: () => Promise.resolve() };
  mq(BookmarkButton, { subject, labels: 'postButton', alert: true }).click('button');

  await jest.advanceTimersByTimeAsync(9999);
  expect(Object.keys(app.alerts.getActiveAlerts())).toHaveLength(1);

  await jest.advanceTimersByTimeAsync(1);
  expect(Object.keys(app.alerts.getActiveAlerts())).toHaveLength(0);
});
