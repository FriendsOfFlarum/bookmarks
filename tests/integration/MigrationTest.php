<?php

/*
 * This file is part of fof/bookmarks.
 *
 * Copyright (c) 2026 FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

namespace FoF\Bookmarks\Tests\integration;

use Flarum\Testing\integration\RetrievesAuthorizedUsers;
use Flarum\Testing\integration\TestCase as BaseTestCase;
use PHPUnit\Framework\Attributes\Test;

/**
 * The schema this extension expects, and the upgrade path from the extensions it
 * replaces.
 *
 * Both migrations are written to be safe on a forum that already has bookmark data from
 * clarkwinkelmann/flarum-ext-bookmarks, -discussion-bookmarks or -post-bookmarks, since
 * `fof/bookmarks` replaces all three. This suite asserts the schema is what the rest of
 * the extension relies on, and that re-running the migrations never destroys data.
 */
class MigrationTest extends BaseTestCase
{
    use RetrievesAuthorizedUsers;

    protected function setUp(): void
    {
        parent::setUp();

        $this->extension('fof-bookmarks');
    }

    /**
     * Find a column in the schema builder's description of a table.
     *
     * doctrine/dbal is no longer a Laravel dependency, so schema introspection goes
     * through the schema builder's own `getColumns()`/`getIndexes()`/`getForeignKeys()`.
     * Those are implemented per driver, which is what makes these assertions hold on
     * MySQL, PostgreSQL and SQLite alike.
     *
     * @return array<string, mixed>
     */
    private function column(string $table, string $name): array
    {
        $columns = $this->database()->getSchemaBuilder()->getColumns($table);

        foreach ($columns as $column) {
            if ($column['name'] === $name) {
                return $column;
            }
        }

        $this->fail("Column $name not found on $table");
    }

    #[Test]
    public function discussion_user_has_a_nullable_bookmarked_at_column(): void
    {
        $schema = $this->database()->getSchemaBuilder();

        $this->assertTrue($schema->hasColumn('discussion_user', 'bookmarked_at'));

        $this->assertTrue(
            $this->column('discussion_user', 'bookmarked_at')['nullable'],
            'bookmarked_at must be nullable'
        );
    }

    /**
     * The bookmarked filter reads this column for every bookmarks page view, so the index
     * matters.
     */
    #[Test]
    public function bookmarked_at_is_indexed(): void
    {
        $indexes = $this->database()->getSchemaBuilder()->getIndexes('discussion_user');

        $indexed = false;

        foreach ($indexes as $index) {
            if (in_array('bookmarked_at', $index['columns'], true)) {
                $indexed = true;
            }
        }

        $this->assertTrue($indexed, 'bookmarked_at should be indexed');
    }

    /**
     * clarkwinkelmann/flarum-ext-bookmarks (v1) left the column behind without an index.
     */
    #[Test]
    public function migrating_over_an_unindexed_bookmarked_at_adds_the_index(): void
    {
        $schema = $this->database()->getSchemaBuilder();

        try {
            foreach ($schema->getIndexes('discussion_user') as $index) {
                if ($index['columns'] === ['bookmarked_at']) {
                    $schema->table('discussion_user', fn ($table) => $table->dropIndex($index['name']));
                }
            }

            $this->assertFalse($schema->hasIndex('discussion_user', ['bookmarked_at']));

            $this->runDiscussionUserMigration();

            $this->assertTrue($schema->hasIndex('discussion_user', ['bookmarked_at']));
        } finally {
            // On MySQL the dropIndex commits the test transaction, so restore the shared schema by hand.
            if (! $schema->hasIndex('discussion_user', ['bookmarked_at'])) {
                $schema->table('discussion_user', fn ($table) => $table->index('bookmarked_at'));
            }
        }
    }

    /**
     * clarkwinkelmann/flarum-ext-discussion-bookmarks left the column behind with its index.
     */
    #[Test]
    public function migrating_over_an_indexed_bookmarked_at_adds_nothing(): void
    {
        $schema = $this->database()->getSchemaBuilder();
        $before = $schema->getIndexes('discussion_user');

        $this->runDiscussionUserMigration();

        $this->assertEqualsCanonicalizing($before, $schema->getIndexes('discussion_user'));
    }

    private function runDiscussionUserMigration(): void
    {
        $migration = require __DIR__.'/../../migrations/2026_08_03_000001_alter_discussion_user_add_bookmarked_at.php';

        $migration['up']($this->database()->getSchemaBuilder());
    }

    #[Test]
    public function post_user_bookmark_table_has_the_expected_shape(): void
    {
        $schema = $this->database()->getSchemaBuilder();

        $this->assertTrue($schema->hasTable('post_user_bookmark'));

        foreach (['post_id', 'user_id', 'created_at'] as $column) {
            $this->assertTrue(
                $schema->hasColumn('post_user_bookmark', $column),
                "post_user_bookmark is missing $column"
            );
        }
    }

    /**
     * `created_at` defaults to the current timestamp, following core's `post_likes`
     * table. That is what lets the relationship be declared with the typed
     * `belongsToMany()` extender instead of a closure calling `withTimestamps()`, so the
     * default is load-bearing rather than a convenience.
     */
    #[Test]
    public function post_user_bookmark_created_at_defaults_to_the_current_timestamp(): void
    {
        $default = (string) $this->column('post_user_bookmark', 'created_at')['default'];

        // Each driver reports this differently: MySQL as `CURRENT_TIMESTAMP`, SQLite as the
        // literal text from the DDL, PostgreSQL as `now()`. All that matters is that the
        // default is the current time rather than absent.
        $this->assertMatchesRegularExpression(
            '/current_timestamp|now\(\)/i',
            $default,
            "created_at should default to the current timestamp, got '$default'"
        );
    }

    /**
     * clarkwinkelmann/flarum-ext-post-bookmarks created the table with `timestamps()`: two
     * nullable columns with no default. Before 2.2.2 the `mariadb` driver skipped the
     * migration that adds the default, so bookmarks made since then have no `created_at`.
     */
    #[Test]
    public function a_legacy_post_user_bookmark_table_on_mariadb_gets_its_created_at_default(): void
    {
        $schema = $this->database()->getSchemaBuilder();

        if ($schema->getConnection()->getDriverName() !== 'mariadb') {
            $this->markTestSkipped('Only forums on the mariadb driver missed the earlier migration.');
        }

        try {
            $schema->drop('post_user_bookmark');
            $schema->create('post_user_bookmark', function ($table) {
                $table->unsignedInteger('post_id');
                $table->unsignedInteger('user_id');
                $table->timestamps();
                $table->primary(['post_id', 'user_id']);
            });

            $this->database()->table('post_user_bookmark')->insert([
                ['post_id' => 1, 'user_id' => 1, 'created_at' => '2021-05-01 10:00:00', 'updated_at' => '2021-05-01 10:00:00'],
                ['post_id' => 2, 'user_id' => 1, 'created_at' => null, 'updated_at' => null],
            ]);

            $migration = require __DIR__.'/../../migrations/2026_12_21_000000_default_post_user_bookmark_created_at_on_mariadb.php';
            $migration['up']($schema);

            $createdAt = $this->column('post_user_bookmark', 'created_at');
            $this->assertFalse($createdAt['nullable']);
            $this->assertMatchesRegularExpression('/current_timestamp/i', (string) $createdAt['default']);

            $rows = $this->database()->table('post_user_bookmark')->pluck('created_at', 'post_id');
            $this->assertEquals('2021-05-01 10:00:00', $rows[1]);
            $this->assertNotNull($rows[2]);

            $this->database()->table('post_user_bookmark')->insert(['post_id' => 3, 'user_id' => 1]);
            $this->assertNotNull(
                $this->database()->table('post_user_bookmark')->where('post_id', 3)->value('created_at')
            );
        } finally {
            // Dropping a table commits the test transaction on MariaDB, so restore the shared schema by hand.
            $schema->dropIfExists('post_user_bookmark');
            (require __DIR__.'/../../migrations/2026_08_03_000000_create_post_user_bookmark_table.php')['up']($schema);
        }
    }

    /**
     * The pivot is keyed on both columns, which is what makes a repeated bookmark a
     * no-op rather than a duplicate row.
     */
    #[Test]
    public function post_user_bookmark_is_keyed_on_both_columns(): void
    {
        $indexes = $this->database()->getSchemaBuilder()->getIndexes('post_user_bookmark');

        $primary = null;

        foreach ($indexes as $index) {
            if ($index['primary']) {
                $primary = $index;
            }
        }

        $this->assertNotNull($primary, 'post_user_bookmark should have a primary key');
        $this->assertEqualsCanonicalizing(['post_id', 'user_id'], $primary['columns']);
    }

    /**
     * Deleting a post or user must take the pivot rows with it rather than leaving
     * orphans behind.
     */
    #[Test]
    public function post_user_bookmark_cascades_on_delete(): void
    {
        $foreignKeys = $this->database()->getSchemaBuilder()->getForeignKeys('post_user_bookmark');

        $this->assertCount(2, $foreignKeys);

        foreach ($foreignKeys as $foreignKey) {
            $this->assertEquals(
                'cascade',
                strtolower((string) $foreignKey['on_delete']),
                'Expected ON DELETE CASCADE for '.implode(',', $foreignKey['columns'])
            );
        }
    }

    /**
     * Disabling the extension must not drop the column, because it may hold bookmarks
     * created by one of the extensions this one replaces. Both `down` handlers are
     * deliberately no-ops.
     */
    #[Test]
    public function rolling_back_preserves_existing_data(): void
    {
        $this->database()->table('users')->insert($this->normalUser());
        // `slug` is NOT NULL with no database default — the model normally fills it in from
        // the title — so a raw insert has to provide it.
        $this->database()->table('discussions')->insert([
            'id' => 1, 'title' => 'Kept', 'slug' => 'kept', 'created_at' => '2026-01-01 00:00:00', 'user_id' => 2, 'comment_count' => 0,
        ]);
        $this->database()->table('posts')->insert([
            'id' => 1, 'number' => 1, 'discussion_id' => 1, 'created_at' => '2026-01-01 00:00:00',
            'user_id' => 2, 'type' => 'comment', 'content' => '<t><p>Kept.</p></t>',
        ]);

        $this->database()->table('discussion_user')->insert([
            'discussion_id' => 1, 'user_id' => 2, 'bookmarked_at' => '2026-02-01 12:00:00',
        ]);
        $this->database()->table('post_user_bookmark')->insert([
            'post_id' => 1, 'user_id' => 2, 'created_at' => '2026-02-01 12:00:00',
        ]);

        $migrator = $this->app()->getContainer()->make(\Flarum\Database\Migrator::class);
        $extension = $this->app()->getContainer()->make(\Flarum\Extension\ExtensionManager::class)
            ->getExtension('fof-bookmarks');

        $migrator->reset($extension->getPath().'/migrations', $extension);

        // The column and table survive, and so do the rows in them.
        $schema = $this->database()->getSchemaBuilder();

        $this->assertTrue(
            $schema->hasColumn('discussion_user', 'bookmarked_at'),
            'Rolling back must not drop bookmarked_at: it may hold data from a replaced extension'
        );
        $this->assertTrue(
            $schema->hasTable('post_user_bookmark'),
            'Rolling back must not drop post_user_bookmark: it may hold data from a replaced extension'
        );

        $this->assertNotNull(
            $this->database()->table('discussion_user')
                ->where('discussion_id', 1)->where('user_id', 2)->value('bookmarked_at')
        );
        $this->assertEquals(
            1,
            $this->database()->table('post_user_bookmark')->where('post_id', 1)->count()
        );
    }
}
