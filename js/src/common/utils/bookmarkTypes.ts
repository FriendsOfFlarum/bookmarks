import app from 'flarum/common/app';

export function discussionBookmarksEnabled(): boolean {
  return !!app.forum.attribute<boolean>('fof-bookmarks.discussionBookmarks');
}

export function postBookmarksEnabled(): boolean {
  return !!app.forum.attribute<boolean>('fof-bookmarks.postBookmarks');
}
