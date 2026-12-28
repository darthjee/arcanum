import { COMMIT_CHANGE } from '../../../../support/factories/commitCommandSetup.js';
import { itConcatenatesCommitAndPushOutput } from '../../../../support/sharedExamples/commitCommandSharedExamples.js';

// `AutoFixIssueCommitChange` — see `support/factories/commitCommandSetup.js`.

itConcatenatesCommitAndPushOutput(COMMIT_CHANGE);
