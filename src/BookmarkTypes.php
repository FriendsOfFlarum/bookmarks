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

use Flarum\Settings\SettingsRepositoryInterface;

class BookmarkTypes
{
    public function __construct(
        protected SettingsRepositoryInterface $settings
    ) {
    }

    public function discussionsEnabled(): bool
    {
        return (bool) $this->settings->get('fof-bookmarks.discussionBookmarks');
    }

    public function postsEnabled(): bool
    {
        return (bool) $this->settings->get('fof-bookmarks.postBookmarks');
    }
}
