<?php

/*
 * This file is part of fof/bookmarks.
 *
 * Copyright (c) 2026 FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

namespace FoF\Bookmarks;

use Carbon\Carbon;
use Flarum\Api\Context;
use Flarum\Api\Resource;
use Flarum\Api\Schema;
use Flarum\Discussion\Discussion;
use Flarum\Discussion\Search\DiscussionSearcher;
use Flarum\Discussion\UserState;
use Flarum\Extend;
use Flarum\Post\Event\Deleted as PostDeleted;
use Flarum\Post\Filter\PostSearcher;
use Flarum\Post\Post;
use Flarum\Search\Database\DatabaseSearchDriver;
use Flarum\User\User;

return [
    (new Extend\Frontend('forum'))
        ->js(__DIR__.'/js/dist/forum.js')
        // The bookmarks page is loaded as its own chunk (see `js/src/forum/extend.ts`).
        // Webpack emits it under `js/dist/forum/`, and registering that directory is what
        // makes those chunks resolvable at runtime.
        ->jsDirectory(__DIR__.'/js/dist/forum')
        ->css(__DIR__.'/less/forum.less')
        ->route('/bookmarks', 'fof-bookmarks', Content\BookmarksPage::class),

    (new Extend\Frontend('admin'))
        ->js(__DIR__.'/js/dist/admin.js')
        ->css(__DIR__.'/less/admin.less'),

    new Extend\Locales(__DIR__.'/locale'),

    // Discussion bookmarks are stored as a timestamp on core's `discussion_user`
    // state table, so they ride along with the state relationship core already loads.
    // Core's UserState only declares `last_read_at` as a date, so the column has to be
    // cast here to come back as a Carbon instance rather than a raw string.
    (new Extend\Model(UserState::class))
        ->cast('bookmarked_at', 'datetime'),

    (new Extend\ApiResource(Resource\DiscussionResource::class))
        ->fields(function () {
            $types = resolve(BookmarkTypes::class);

            return [
                Schema\Boolean::make('bookmarked')
                    ->get(function (Discussion $discussion) use ($types): bool {
                        if (! $types->discussionsEnabled()) {
                            return false;
                        }

                        return $discussion->state ? ! is_null($discussion->state->bookmarked_at) : false;
                    })
                    // While the admin has this type turned off, a write is refused with a 403 and nothing else in the request is applied; stored bookmarks stay.
                    ->writable(fn () => $types->discussionsEnabled())
                    // The state row belongs to the actor rather than the discussion, so it is
                    // written after the discussion itself has been saved.
                    ->save(function (Discussion $discussion, bool $value, Context $context): void {
                        $actor = $context->getActor();

                        $actor->assertRegistered();

                        $state = $discussion->stateFor($actor);
                        $state->bookmarked_at = $value ? Carbon::now() : null;
                        $state->save();
                    }),
            ];
        }),

    (new Extend\Event())
        ->listen(PostDeleted::class, Listeners\DeleteBookmarksOnPostDeletion::class),

    // Post bookmarks have no core-provided state row, so they use their own pivot
    // table. `bookmarkState` holds any user's row unless it is constrained to one, as
    // ScopeBookmarkState does; the `bookmarked` field below does not read it.
    (new Extend\Model(Post::class))
        ->belongsToMany('bookmarks', User::class, 'post_user_bookmark', 'post_id', 'user_id')
        ->hasOne('bookmarkState', BookmarkState::class, 'post_id'),

    (new Extend\ApiResource(Resource\PostResource::class))
        ->fields(function () {
            $types = resolve(BookmarkTypes::class);

            return [
                Schema\Boolean::make('bookmarked')
                    // Every post a response serializes, listed or included, has its bookmark
                    // looked up together with the others rather than one at a time: see
                    // BookmarkStateBuffer. That happens during serialization, after `save()`
                    // below, so the response to a bookmark toggle reports what was just written.
                    ->get(fn (Post $post, Context $context) => $types->postsEnabled()
                        ? BookmarkStateBuffer::defer($post, $context)
                        : false)
                    // While the admin has this type turned off, a write is refused with a 403 and nothing else in the request is applied; stored bookmarks stay.
                    ->writable(fn () => $types->postsEnabled())
                    // Written with `save()` rather than `set()` because the pivot row needs the
                    // post's ID, which does not exist until a newly created post is saved.
                    ->save(function (Post $post, bool $value, Context $context): void {
                        $actor = $context->getActor();

                        $actor->assertRegistered();

                        if ($value) {
                            // `syncWithoutDetaching` is idempotent, so bookmarking an
                            // already-bookmarked post is a no-op rather than a duplicate key error.
                            $post->bookmarks()->syncWithoutDetaching([$actor->id]);
                        } else {
                            $post->bookmarks()->detach($actor->id);
                        }
                    }),
            ];
        }),

    // Defaults are registered so every setting has a usable value in the forum payload
    // before an admin has ever opened the extension page.
    (new Extend\Settings())
        ->default('fof-bookmarks.discussionBookmarks', '1')
        ->default('fof-bookmarks.postBookmarks', '1')
        ->default('fof-bookmarks.independentButton', '1')
        ->default('fof-bookmarks.postButtonPosition', 'header')
        ->default('fof-bookmarks.postHeaderBadge', '0')
        ->serializeToForum('fof-bookmarks.discussionBookmarks', 'fof-bookmarks.discussionBookmarks', 'boolval')
        ->serializeToForum('fof-bookmarks.postBookmarks', 'fof-bookmarks.postBookmarks', 'boolval')
        ->serializeToForum('fof-bookmarks.independentButton', 'fof-bookmarks.independentButton', 'boolval')
        ->serializeToForum('fof-bookmarks.postButtonPosition', 'fof-bookmarks.postButtonPosition')
        ->serializeToForum('fof-bookmarks.postHeaderBadge', 'fof-bookmarks.postHeaderBadge', 'boolval'),
    (new Extend\SearchDriver(DatabaseSearchDriver::class))
        ->addFilter(DiscussionSearcher::class, Search\Filter\DiscussionBookmarkedFilter::class)
        ->addFilter(PostSearcher::class, Search\Filter\PostBookmarkedFilter::class)
        // fof/blog hides blog-tagged discussions from every discussion listing, which
        // would silently drop bookmarked articles from the bookmarks page.
        ->addMutator(DiscussionSearcher::class, Search\AllowBlogArticlesWhenFilteringBookmarks::class),
];
