# Agent instructions

## Documentation

Write and edit every README (`README.md` and `packages/*/README.md`) and `CHANGELOG.md` with the `asd-ste100` skill (Simplified Technical English). The skill is in `.agents/skills/asd-ste100`. Use its STE-flavored mode, and lint the files before you finish:

```sh
python3 .agents/skills/asd-ste100/scripts/ste-lint.py README.md CHANGELOG.md packages/*/README.md
```

Do not change a README file (`README.md` or `packages/*/README.md`) without confirmation from the user. After you change code, find the README text that is now wrong or missing. Report each place with its file and line, and the change that it needs. Edit a README only after the user accepts that change.

## Comments

Do not write comments in code. This covers `//` comments, `/* */` blocks and JSDoc.

A comment is allowed only when it refers to an external source, for example a bug report or a specification. Such a comment must contain a URL. If a comment has no URL, remove it.

Two kinds of comment stay, because a tool needs them: the shebang line (`#!`) and directives such as `@ts-expect-error`. Do not add explanation text to a directive.
