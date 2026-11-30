import BookmarkedGambit from './BookmarkedGambit';
import { discussionBookmarksEnabled } from '../utils/bookmarkTypes';

export default class DiscussionBookmarkedGambit extends BookmarkedGambit {
  enabled(): boolean {
    return super.enabled() && discussionBookmarksEnabled();
  }
}
