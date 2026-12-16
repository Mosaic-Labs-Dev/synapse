# Research-needed issues

A value or claim that nobody can source yet is not picked by whoever happens to be writing the code. It gets a `research-needed` issue, is researched from real data and the literature, and is then decided in a PR that links the evidence.

## When to open one

- Code needs a number and `docs/parameters.md` has no row, or the row says `TBD` or "guess".
- An ADR or PR states something as fact with no source.
- The red team marks something unsupported and it can't be fixed in the PR.
- A simulator result depends heavily on a value that is a guess.

Search open issues first (`label:research-needed`) and add to an existing one instead of opening a duplicate.

## What the issue says

Use the **Research needed** issue form. It asks for:

- **The value or claim**, and its parameter ID if it has one.
- **Where it is used:** files, ADRs, and what changes if it is wrong (does it change which item is picked, or a mark, or only a display?).
- **Candidate sources:** datasets we can measure it from (our own simulator, the extracted course maps, past papers, public learning datasets) and literature to check.
- **How it could be learned instead:** can it be fitted per student from their own data, derived from the maths, or tuned in the simulator? That beats any fixed number.
- **Done when:** a short research note with citations, a recommended value or method, and the parameter row and ADR changes to make.

Labels: `research-needed`, `type:spike`, and the area label.

## Doing the research

A research issue is an ordinary issue and an agent can work on it. Scale the effort to what is at stake ([how deep to go](red-team.md#how-deep-to-go)): a value that changes what students are taught or how they are marked deserves deep research, with several primary sources and evidence against as well as for; a display detail does not.

1. Prefer measuring over reading: fit the value from real data where we have it.
2. Then the literature: find primary sources, read what they actually report, and note the population and setting (lab vs classroom, which subject, which age).
3. Write the note at `docs/research/<issue>-<short-name>.md`: the question, the sources, and the recommendation. Mark anything unverified. For each source give:
   - the full citation, a link or DOI, and the date you read it;
   - its type and quality: peer-reviewed or preprint, venue, method, sample size, setting (lab or classroom, subject, age), recency and any conflict of interest;
   - what it actually found, stated accurately, and its limitations;
   - how well it applies to Vanilla, and an evidence rating: **strong** (several good studies agree, or our own data), **moderate** (one good study, or several weaker ones), **weak** (indirect, small or contested) or **none**.
4. In the same PR, update the parameter row (value, source, status `Proposed`) and the ADR if one is affected, with links to the note.
5. The PR is red-teamed like any other ([red-team.md](red-team.md)): the reviewer checks that every source exists and says what the note claims.
6. Leave the decision to a person: the PR proposes, it doesn't accept. Status stays `Proposed` until someone with authority merges it.

If the evidence is thin, say so and recommend a way to learn the value from data, rather than forcing a number.
