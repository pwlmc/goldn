# Claude instructions

## Documentation

Write and edit every README (`README.md` and `packages/*/README.md`) with the `asd-ste100` skill (Simplified Technical English). The skill is in `.claude/skills/asd-ste100`. Use its STE-flavored mode, and lint the file before you finish:

```sh
python3 .agents/skills/asd-ste100/scripts/ste-lint.py README.md
```
