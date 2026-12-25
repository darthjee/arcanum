import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import Tags, { ACTIONABLE_TAGS, LABEL_TO_TAG, TAG_TO_LABEL } from '../../../../lib/utils/issue/Tags.js';
import { REPO_ROOT } from '../../../support/utils/runCommand.js';

const execFileAsync = promisify(execFile);
const TAGS_SH = path.join(REPO_ROOT, 'arcanum', '_lib', 'tags.sh');

describe('Tags', () => {
  describe('TAG_TO_LABEL', () => {
    it('is the exact inversion of LABEL_TO_TAG', () => {
      const expected = Object.fromEntries(
        Object.entries(LABEL_TO_TAG).map(([label, tag]) => [tag, label])
      );

      expect(TAG_TO_LABEL).toEqual(expected);
    });

    it('maps every canonical tag back to its GitHub label', () => {
      expect(TAG_TO_LABEL.created).toEqual('Created');
      expect(TAG_TO_LABEL.ready_for_work).toEqual('Ready for Work');
      expect(TAG_TO_LABEL.shipit).toEqual('shipit');
      expect(TAG_TO_LABEL.epic).toEqual('Epic');
      expect(TAG_TO_LABEL.needs_input).toEqual('Needs Input');
    });
  });

  describe('tags.sh parity', () => {
    it('maps every label and tag the same way in both directions', async () => {
      const script = `source "${TAGS_SH}"; for label in "$@"; do ` +
        'tag="$(_tag_for_label "$label")"; echo "$tag=$(_tag_label_for "$tag")"; done';
      const { stdout } = await execFileAsync('bash', ['-c', script, 'parity', ...Object.keys(LABEL_TO_TAG)]);

      expect(stdout.split('\n').filter(Boolean)).toEqual(
        Object.entries(LABEL_TO_TAG).map(([label, tag]) => `${tag}=${label}`)
      );
    });
  });

  describe('.extractTags', () => {
    it('maps recognized GitHub labels to their canonical tag names', () => {
      expect(Tags.extractTags(['Created', 'Ready for Work'])).toEqual(['created', 'ready_for_work']);
    });

    it('maps every documented label in the canonical table', () => {
      const labels = [
        'Created', 'Ready for Work', 'shipit', 'Working', 'Question', 'Fetched',
        'Refined', 'Ready', 'Enqueued', 'Idea', 'Writting', 'Enhancing', 'PR',
        'Planning', 'Split', 'Spawned', 'Epic', 'Needs Input'
      ];
      const expected = [
        'created', 'ready_for_work', 'shipit', 'working', 'question', 'fetched',
        'refined', 'ready', 'enqueued', 'idea', 'writting', 'enhancing', 'pr',
        'planning', 'split', 'spawned', 'epic', 'needs_input'
      ];

      expect(Tags.extractTags(labels)).toEqual(expected);
    });

    it('silently ignores unrecognized labels', () => {
      expect(Tags.extractTags(['Created', 'Bug', 'Feature'])).toEqual(['created']);
    });

    it('deduplicates while preserving first-occurrence order', () => {
      expect(Tags.extractTags(['Ready', 'Created', 'Ready'])).toEqual(['ready', 'created']);
    });

    it('returns an empty array for an empty/undefined input', () => {
      expect(Tags.extractTags([])).toEqual([]);
      expect(Tags.extractTags(undefined)).toEqual([]);
    });
  });

  describe('.actionableTags', () => {
    it('lists question, created, ready_for_work as the actionable tags', () => {
      expect(ACTIONABLE_TAGS).toEqual(['question', 'created', 'ready_for_work']);
    });

    it('returns the present actionable tags in the fixed order', () => {
      expect(Tags.actionableTags(['Ready for Work', 'Bug', 'Question', 'Created'])).toEqual([
        'question', 'created', 'ready_for_work'
      ]);
    });

    it('omits absent actionable tags and ignores non-actionable ones', () => {
      expect(Tags.actionableTags(['Ready for Work', 'shipit'])).toEqual(['ready_for_work']);
    });

    it('treats epic as a non-actionable tag', () => {
      expect(LABEL_TO_TAG.Epic).toEqual('epic');
      expect(ACTIONABLE_TAGS).not.toContain('epic');
      expect(Tags.actionableTags(['Epic'])).toEqual([]);
    });

    it('treats needs_input as a non-actionable tag', () => {
      expect(ACTIONABLE_TAGS).not.toContain('needs_input');
      expect(Tags.actionableTags(['Needs Input'])).toEqual([]);
    });

    it('returns [] when none are present', () => {
      expect(Tags.actionableTags(['Bug', 'Enqueued'])).toEqual([]);
      expect(Tags.actionableTags([])).toEqual([]);
      expect(Tags.actionableTags(undefined)).toEqual([]);
    });
  });
});
