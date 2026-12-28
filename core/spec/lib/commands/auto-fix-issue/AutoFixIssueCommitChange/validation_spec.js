import { COMMIT_CHANGE } from '../../../../support/factories/commitCommandSetup.js';
import {
  itRefusesDetachedHead, itValidatesArguments
} from '../../../../support/sharedExamples/commitCommandSharedExamples.js';

// `AutoFixIssueCommitChange` — see `support/factories/commitCommandSetup.js`.

itValidatesArguments(COMMIT_CHANGE);

itRefusesDetachedHead(COMMIT_CHANGE, {
  title: 'refuses before building the message, committing or pushing',
  args: COMMIT_CHANGE.args,
  spyOnTrailers: true
});
