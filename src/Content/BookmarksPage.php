<?php

/*
 * This file is part of fof/bookmarks.
 *
 * Copyright (c) 2026 FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

namespace FoF\Bookmarks\Content;

use Flarum\Frontend\Document;
use Flarum\Http\Exception\RouteNotFoundException;
use FoF\Bookmarks\BookmarkTypes;
use Psr\Http\Message\ServerRequestInterface;

/**
 * The bookmarks page has nothing to list while both kinds of bookmark are off.
 */
class BookmarksPage
{
    public function __construct(
        protected BookmarkTypes $types
    ) {
    }

    public function __invoke(Document $document, ServerRequestInterface $request): void
    {
        if (! $this->types->discussionsEnabled() && ! $this->types->postsEnabled()) {
            throw new RouteNotFoundException();
        }
    }
}
