import BookmarkedGambit from './BookmarkedGambit';
import { postBookmarksEnabled } from '../utils/bookmarkTypes';

export default class PostBookmarkedGambit extends BookmarkedGambit {
  enabled(): boolean {
    return super.enabled() && postBookmarksEnabled();
  }
}
