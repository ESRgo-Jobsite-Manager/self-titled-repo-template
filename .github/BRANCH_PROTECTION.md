# Branch Protection Policy

`main` is protected by the GitHub Repository Ruleset in `.github/rulesets/main-protection.json`.

## Rules Enforced on `main`
- No branch deletion or force pushes.
- Linear history required.
- Pull request required before merge (1 approving review, CODEOWNERS review, dismiss stale reviews, resolve review threads).
- Required status check: `branch-guard`.

## Apply Automatically

Once `branch-guard` has run at least once on the repository:

```bash
# Preview
.github/scripts/apply-branch-protection.sh --dry-run

# Apply
.github/scripts/apply-branch-protection.sh
```

## Local Safety Hook

Enable the local pre-push guard so accidental direct pushes to `main` are blocked before they reach GitHub:

```bash
git config core.hooksPath .githooks
```
