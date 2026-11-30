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

use Flarum\Settings\SettingsRepositoryInterface;
use PHPUnit\Framework\Attributes\Test;
use Psr\Http\Message\ResponseInterface;

/**
 * Discussion and post bookmarks can each be switched off. A disabled type behaves as if
 * nothing of that type is bookmarked, while its stored bookmarks are kept so that
 * switching it back on restores them.
 */
class BookmarkTypeSettingsTest extends TestCase
{
    private function patch(string $type, int $id, array $attributes, ?int $actor = 2): ResponseInterface
    {
        return $this->send(
            $this->request('PATCH', "/api/$type/$id", [
                'authenticatedAs' => $actor,
                'json' => ['data' => ['attributes' => $attributes]],
            ])
        );
    }

    private function bookmarked(string $type, int $id): bool
    {
        $response = $this->send($this->request('GET', "/api/$type/$id", ['authenticatedAs' => 2]));

        return $this->json($response)['data']['attributes']['bookmarked'];
    }

    /**
     * @param array<string, mixed> $filter
     * @return array<string>
     */
    private function listed(string $type, array $filter): array
    {
        $response = $this->send(
            $this->request('GET', "/api/$type", ['authenticatedAs' => 2])
                ->withQueryParams(['filter' => $filter])
        );

        return array_column($this->json($response)['data'], 'id');
    }

    private function discussionBookmarkedAt(int $discussionId): ?string
    {
        return $this->database()->table('discussion_user')
            ->where('discussion_id', $discussionId)->where('user_id', 2)
            ->value('bookmarked_at');
    }

    private function postBookmarkCount(int $postId): int
    {
        return $this->database()->table('post_user_bookmark')
            ->where('post_id', $postId)->where('user_id', 2)
            ->count();
    }

    #[Test]
    public function bookmarking_a_discussion_is_refused_while_discussion_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');

        $response = $this->patch('discussions', 1, ['bookmarked' => true]);

        $this->assertEquals(403, $response->getStatusCode());
        $this->assertNull($this->discussionBookmarkedAt(1));
    }

    /**
     * The refusal comes before anything is saved, so the rest of the request is not
     * applied either.
     */
    #[Test]
    public function a_refused_discussion_bookmark_saves_nothing_else_from_the_request(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');

        $response = $this->patch('discussions', 1, ['title' => 'Renamed', 'bookmarked' => true], 1);

        $this->assertEquals(403, $response->getStatusCode());
        $this->assertSame('First discussion', $this->database()->table('discussions')->where('id', 1)->value('title'));
    }

    #[Test]
    public function removing_a_discussion_bookmark_is_refused_and_keeps_it_while_discussion_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');
        $this->bookmarkDiscussion(1, 2);

        $response = $this->patch('discussions', 1, ['bookmarked' => false]);

        $this->assertEquals(403, $response->getStatusCode());
        $this->assertNotNull($this->discussionBookmarkedAt(1));
    }

    #[Test]
    public function a_stored_discussion_bookmark_reads_as_not_bookmarked_while_discussion_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');
        $this->bookmarkDiscussion(1, 2);

        $this->assertFalse($this->bookmarked('discussions', 1));
    }

    #[Test]
    public function the_discussion_filter_matches_nothing_while_discussion_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');
        $this->bookmarkDiscussion(2, 2);

        $this->assertSame([], $this->listed('discussions', ['bookmarked' => '1']));
        $this->assertEqualsCanonicalizing(['1', '2'], $this->listed('discussions', ['-bookmarked' => '1']));
    }

    #[Test]
    public function post_bookmarks_still_work_while_discussion_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');

        $response = $this->patch('posts', 1, ['bookmarked' => true]);

        $this->assertEquals(200, $response->getStatusCode());
        $this->assertTrue($this->json($response)['data']['attributes']['bookmarked']);
        $this->assertSame(['1'], $this->listed('posts', ['bookmarked' => '1']));
    }

    #[Test]
    public function bookmarking_a_post_is_refused_while_post_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.postBookmarks', '0');

        $response = $this->patch('posts', 1, ['bookmarked' => true]);

        $this->assertEquals(403, $response->getStatusCode());
        $this->assertSame(0, $this->postBookmarkCount(1));
    }

    #[Test]
    public function a_refused_post_bookmark_saves_nothing_else_from_the_request(): void
    {
        $this->setting('fof-bookmarks.postBookmarks', '0');

        $response = $this->patch('posts', 1, ['content' => 'Edited content.', 'bookmarked' => true], 1);

        $this->assertEquals(403, $response->getStatusCode());
        $this->assertStringContainsString('First discussion, first post.', $this->database()->table('posts')->where('id', 1)->value('content'));
    }

    #[Test]
    public function removing_a_post_bookmark_is_refused_and_keeps_it_while_post_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.postBookmarks', '0');
        $this->bookmarkPost(1, 2);

        $response = $this->patch('posts', 1, ['bookmarked' => false]);

        $this->assertEquals(403, $response->getStatusCode());
        $this->assertSame(1, $this->postBookmarkCount(1));
    }

    #[Test]
    public function a_stored_post_bookmark_reads_as_not_bookmarked_while_post_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.postBookmarks', '0');
        $this->bookmarkPost(1, 2);

        $this->assertFalse($this->bookmarked('posts', 1));
    }

    #[Test]
    public function post_bookmarks_are_not_looked_up_while_post_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.postBookmarks', '0');
        $this->bookmarkPost(1, 2);

        [$response, $queries] = $this->sendLoggingQueries(
            $this->request('GET', '/api/posts', ['authenticatedAs' => 2])
                ->withQueryParams(['filter' => ['discussion' => 1]])
        );

        $this->assertSame([1 => false, 2 => false], $this->postBookmarks($response));
        $this->assertSame(0, $this->bookmarkQueries($queries));
    }

    #[Test]
    public function the_post_filter_matches_nothing_while_post_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.postBookmarks', '0');
        $this->bookmarkPost(1, 2);

        $this->assertSame([], $this->listed('posts', ['bookmarked' => '1']));
        $this->assertContains('1', $this->listed('posts', ['-bookmarked' => '1']));
    }

    #[Test]
    public function discussion_bookmarks_still_work_while_post_bookmarks_are_off(): void
    {
        $this->setting('fof-bookmarks.postBookmarks', '0');

        $response = $this->patch('discussions', 1, ['bookmarked' => true]);

        $this->assertEquals(200, $response->getStatusCode());
        $this->assertTrue($this->json($response)['data']['attributes']['bookmarked']);
        $this->assertSame(['1'], $this->listed('discussions', ['bookmarked' => '1']));
    }

    #[Test]
    public function both_types_are_refused_while_both_are_off(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');
        $this->setting('fof-bookmarks.postBookmarks', '0');

        $this->assertEquals(403, $this->patch('discussions', 1, ['bookmarked' => true])->getStatusCode());
        $this->assertEquals(403, $this->patch('posts', 1, ['bookmarked' => true])->getStatusCode());
    }

    /**
     * Core's update endpoints require a signed-in actor before any field is checked.
     */
    #[Test]
    public function a_guest_is_refused_with_401_while_the_type_is_off(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');

        $response = $this->send(
            $this->requestWithCsrfToken(
                $this->request('PATCH', '/api/discussions/1', [
                    'json' => ['data' => ['attributes' => ['bookmarked' => true]]],
                ])
            )
        );

        $this->assertEquals(401, $response->getStatusCode());
        $this->assertNull($this->discussionBookmarkedAt(1));
    }

    #[Test]
    public function the_bookmarks_page_is_not_found_while_both_types_are_off(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');
        $this->setting('fof-bookmarks.postBookmarks', '0');

        $response = $this->send($this->request('GET', '/bookmarks', ['authenticatedAs' => 2]));

        $this->assertEquals(404, $response->getStatusCode());
    }

    #[Test]
    public function the_bookmarks_page_is_shown_while_only_discussion_bookmarks_are_on(): void
    {
        $this->setting('fof-bookmarks.postBookmarks', '0');

        $response = $this->send($this->request('GET', '/bookmarks', ['authenticatedAs' => 2]));

        $this->assertEquals(200, $response->getStatusCode());
    }

    #[Test]
    public function the_bookmarks_page_is_shown_while_only_post_bookmarks_are_on(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');

        $response = $this->send($this->request('GET', '/bookmarks', ['authenticatedAs' => 2]));

        $this->assertEquals(200, $response->getStatusCode());
    }

    #[Test]
    public function switching_the_types_back_on_restores_the_stored_bookmarks(): void
    {
        $this->setting('fof-bookmarks.discussionBookmarks', '0');
        $this->setting('fof-bookmarks.postBookmarks', '0');
        $this->bookmarkDiscussion(1, 2);
        $this->bookmarkPost(1, 2);

        $this->assertFalse($this->bookmarked('discussions', 1));
        $this->assertFalse($this->bookmarked('posts', 1));

        $settings = $this->app()->getContainer()->make(SettingsRepositoryInterface::class);
        $settings->set('fof-bookmarks.discussionBookmarks', '1');
        $settings->set('fof-bookmarks.postBookmarks', '1');

        $this->assertTrue($this->bookmarked('discussions', 1));
        $this->assertTrue($this->bookmarked('posts', 1));
        $this->assertSame(['1'], $this->listed('discussions', ['bookmarked' => '1']));
        $this->assertSame(['1'], $this->listed('posts', ['bookmarked' => '1']));
    }
}
