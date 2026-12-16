# When a lesson loses a maths command in JSON

For [#101](https://github.com/Mosaic-Labs-Dev/vanilla/issues/101) and [#504](https://github.com/Mosaic-Labs-Dev/vanilla/issues/504). Checked 16 December 2026. [ADR-0118](../decisions/0118-lesson-prose.md) proposes a restriction on new lesson drafts. Its effect on learners is **unverified**.

## What the decoder can tell us

A model may return a backslash verbatim where JSON needs two. In a JavaScript console, compare the first code point of each decoded string.

```js
for (const name of ["frac", "times", "beta", "rho", "neq"]) {
  const slash = String.fromCodePoint(92)
  const first = n => JSON.parse('"' + slash.repeat(n) + name + '"').codePointAt(0)
  console.log(name, first(1), first(2))
}
```

On Node 24.22.3 the single-backslash versions begin with form feed (12), tab (9), backspace (8), carriage return (13) and line feed (10). Each doubled form begins with a literal backslash (92). The parser is following the JSON grammar. Invalid escapes such as a single backslash before `leq` already fail parsing.

The [original lesson validator](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0ff2389/packages/core/src/questions/text-lesson.ts#L9-L28) accepted any nonblank string. Prepared replies and the FakeLlm generator accepted all five single-backslash cases. A corrupted criterion could also enter the embedded check. We reproduced these failures with synthetic replies. No student work, live calls or prevalence estimates were used.

## Evidence and limits

All sources below were read on 16 December 2026. These are specifications and reference material. They are strong evidence for syntax in their respective systems. They do not measure the frequency of errors, the effectiveness of a correction request or learning outcomes. There is no classroom sample. Funding and competing interests were not evaluated.

- T. Bray, ed. (2017). *The JavaScript Object Notation (JSON) Data Interchange Format*, IETF RFC 8259, [§7](https://doi.org/10.17487/RFC8259). Read via a [pinned text mirror](https://github.com/acidvegas/rfcs/blob/c126d0f8b8611e072909422a080f008da154b133/rfcs/rfc8259.txt#L424-L479). Direct access to the RFC Editor was unavailable. Its grammar defines the short escapes and requires escaping U+0000 through U+001F inside strings. A restriction on decoded text goes further.
- Ecma International, TC39. *ECMAScript Language Specification*, draft at `7cff4af`, [ParseJSON](https://github.com/tc39/ecma262/blob/7cff4afe1dd8ee44d877de8dd7e6853f71cf1fd1/spec.html#L47637-L47656) and [JSON string escapes](https://github.com/tc39/ecma262/blob/7cff4afe1dd8ee44d877de8dd7e6853f71cf1fd1/spec.html#L48118-L48204). The language algorithm explains the decoded values. It cannot infer intended notation.
- Unicode Consortium (2025). *Unicode Character Database 17.0.0*, [DerivedGeneralCategory](https://github.com/unicode-org/unicodetools/blob/dab2709cbea876ec702b6cb150921e8e611e4891/unicodetools/data/ucd/17.0.0/extracted/DerivedGeneralCategory.txt#L3530-L3535). The control category `Cc` covers U+0000–001F and U+007F–009F. The category includes legitimate formatting characters. It supplies no educational policy.
- CommonMark contributors. *CommonMark Spec*, [lines and tabs at 8a5f764](https://github.com/commonmark/commonmark-spec/blob/8a5f7646e9f67c3004f023d262b3e6b596afc2ed/spec.txt#L309-L356). The examples include structural uses of tabs and recognise bare carriage returns as line endings. Python Software Foundation. *Python Language Reference*, [lexical analysis at f5806e0](https://github.com/python/cpython/blob/f5806e035b4243517b8573e0212291b1f58f4996/Doc/reference/lexical_analysis.rst#L268-L282). Indentation can change statement grouping. These examples argue against silently deleting or replacing controls. A request for spaces can itself exclude material that needs literal tabs.

## Boundary and open questions

Use the [lesson tests](../../packages/core/test/text-lesson.test.ts) to compare prepared and awaited replies. Preserve accepted LF and CRLF exactly. A decoded LF followed by `eq` could be ordinary text on a new line or a damaged maths command. Rejecting every such sequence would guess at the writer's intent. Keep source review under [#404](https://github.com/Mosaic-Labs-Dev/vanilla/issues/404) and question review under [#154](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154).

For a future evaluation, have reviewers label both valid formatting and damaged examples in representative maths, prose and code lessons. Include accepted and rejected drafts. Compare corrupted displays, needless rejection and correction cost at the same tasks. Report unresolved cases separately. Fenced examples also encounter [#237](https://github.com/Mosaic-Labs-Dev/vanilla/issues/237) before field validation.
