<?php

/*
 * This file is part of fof/bookmarks.
 *
 * Copyright (c) 2026 FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

use Illuminate\Database\Schema\Builder;

/*
 * Before 2.2.2, the `default_post_user_bookmark_created_at` migration did nothing on the
 * `mariadb` driver, so a table left by clarkwinkelmann/flarum-ext-post-bookmarks kept
 * `created_at` nullable with no default, and post bookmarks made since are missing it.
 * That migration has already been recorded as run on those forums, hence this one.
 */
return [
    'up' => function (Builder $schema) {
        $connection = $schema->getConnection();

        if ($connection->getDriverName() !== 'mariadb' || ! $schema->hasTable('post_user_bookmark')) {
            return;
        }

        $table = $connection->getTablePrefix().'post_user_bookmark';
        $hasUpdatedAt = $schema->hasColumn('post_user_bookmark', 'updated_at');

        $connection->table('post_user_bookmark')
            ->whereNull('created_at')
            ->update(['created_at' => $hasUpdatedAt ? $connection->raw('COALESCE(updated_at, CURRENT_TIMESTAMP)') : $connection->raw('CURRENT_TIMESTAMP')]);

        $connection->statement(
            "ALTER TABLE `$table` MODIFY `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP"
        );

        if ($hasUpdatedAt) {
            $connection->statement(
                "ALTER TABLE `$table` MODIFY `updated_at` TIMESTAMP NULL DEFAULT NULL"
            );
        }
    },
    'down' => function (Builder $schema) {
        // Reverting would make post bookmark inserts lose their date again.
    },
];
