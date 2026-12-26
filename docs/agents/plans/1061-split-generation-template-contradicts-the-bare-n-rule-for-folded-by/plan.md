# Plan: Split generation template contradicts the bare #N rule for Folded by

Issue: [1061-split-generation-template-contradicts-the-bare-n-rule-for-folded-by.md](../../issues/1061-split-generation-template-contradicts-the-bare-n-rule-for-folded-by.md)

## Overview
The generation template will ask for a bare `#N` in the hub's `**Folded by:**`, and `spec_flow_link` will stamp the fold issue's number into the generation issue's body once the sub-issues exist. A readable lookup instruction stays in the body until the number is stamped.

## Agents involved

- [node](node.md)
- [skill-writer](skill-writer.md)

## Shared contracts

The generation issue body holds one fold-issue span, between these exact markers:

- Written by the template (skill-writer): `<!-- fold-issue -->the sub-issue of #%%PARENT%% labelled \`Spec Fold\`<!-- /fold-issue -->`
- After stamping (node): `<!-- fold-issue -->#<fold issue number><!-- /fold-issue -->`

The markers are kept after stamping, so a re-run finds the same span and changes nothing. The stdout and exit codes of `spec_flow_link.sh` do not change.
