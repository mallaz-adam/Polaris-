// The review tools, in a file of their own. Only review mode reads it, before its first frame.
import { createReviewDrafts } from './writing/WritingReview';

export { IdentityStudio } from './studio/IdentityStudio';
export { WritingReview } from './writing/WritingReview';
export const drafts = createReviewDrafts();
