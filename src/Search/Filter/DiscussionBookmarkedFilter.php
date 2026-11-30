<?php

/*
 * This file is part of fof/bookmarks.
 *
 * Copyright (c) 2026 FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

namespace FoF\Bookmarks\Search\Filter;

use Flarum\Search\Database\DatabaseSearchState;
use Flarum\Search\Filter\FilterInterface;
use Flarum\Search\SearchState;
use FoF\Bookmarks\BookmarkTypes;
use Illuminate\Database\Query\Builder;

/**
 * Restricts a discussion listing to the actor's bookmarked discussions.
 *
 * Discussion bookmarks are a timestamp on core's `discussion_user` state table.
 *
 * @implements FilterInterface<DatabaseSearchState>
 */
class DiscussionBookmarkedFilter implements FilterInterface
{
    public const KEY = 'bookmarked';

    public function __construct(
        protected BookmarkTypes $types
    ) {
    }

    public function getFilterKey(): string
    {
        return self::KEY;
    }

    public function filter(SearchState $state, array|string $value, bool $negate): void
    {
        if (! $this->types->discussionsEnabled()) {
            // Nothing is bookmarked, so only the negated filter matches anything.
            if (! $negate) {
                $state->getQuery()->whereRaw('1 = 0');
            }

            return;
        }

        $actor = $state->getActor();

        $method = $negate ? 'whereNotIn' : 'whereIn';

        $state->getQuery()->$method('discussions.id', function (Builder $query) use ($actor) {
            $query->select('discussion_id')
                ->from('discussion_user')
                ->where('user_id', $actor->id)
                ->whereNotNull('bookmarked_at');
        });
    }
}
