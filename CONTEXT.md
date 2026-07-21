# Syntax Diff

Syntax Diff describes source changes as relationships between parsed code structures rather than only changed lines.

## Language

**Revision**:
A Git commit selected directly or through a branch or tag name.
_Avoid_: Version, branch when tags and commits are also valid

**Syntax snapshot**:
The concrete syntax tree produced for one file at one revision.
_Avoid_: AST, because Tree-sitter preserves concrete syntax details

**Node correspondence**:
The proposed identity relationship between one syntax node in the base snapshot and one in the target snapshot.
_Avoid_: Equality, match

**Linked snapshot view**:
A comparison that preserves both syntax snapshots side by side and connects corresponding nodes across them.
_Avoid_: Merged tree, overlay

**Change classification**:
The added, removed, unchanged, or eventually modified meaning assigned after correspondence is established.
_Avoid_: Diff status

**Change emphasis**:
The visual distinction between a direct changed region and unmatched ancestor context surrounding it; it does not alter change classification.
_Avoid_: Change classification

**Structural relocation**:
A change in the corresponding parent or sibling position of otherwise unchanged syntax.
_Avoid_: Modification, because the syntax itself remains unchanged
