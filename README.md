# Ideal Git

Review commits in bb's existing Info and Diff panels. Requires bb 0.52 or later with the built-in Git plugin (`bb--git`) enabled.

- When the working folder differs from the project folder, it appears beside the project below the composer. Hover or focus it to see the full path in a tooltip. Click to copy the path.
- Info → Commits shows a copyable short SHA and line counts for each commit. Click the SHA to copy the full hash. Click the subject for the original Git diff.
- Click an underlined commit hash in chat to open the built-in Diff. Ideal Git selects Info and activates the matching commit row, expanding the list if needed. You may briefly see Info while it mounts.
- If the commit isn't available in Info, Ideal Git reuses one closable **Commit diff** tab per thread. It reads patches through Git RPC and displays them with bb's Diff component.
- The code background and syntax colors in both tabs follow the panel's light or dark theme.

## Install from GitHub

```sh
bb plugin install git:https://github.com/idealatom/bb-plugin-ideal-git.git@v0.2.0
```

Run `bb plugin disable ideal-git` to turn off the enhancements.

## Local development

```sh
npm ci
npm run typecheck
npm test
npm run build
bb plugin install .
```

The enhancements depend on bb's markup for messages and commit rows. Recheck both after updating bb. No changes to the installed app, repositories or message source are required.
