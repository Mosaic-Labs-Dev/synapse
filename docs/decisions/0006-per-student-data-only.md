# ADR-0006: Learn from each student's own data only, with no pooling

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** in part, [ADR-0127](0127-hosted-student-data-and-children.md) (the jurisdiction note; Proposed)
- **Parameters:** Affects every row in group B and C of the [register](../parameters.md)

## Context

Many adaptive systems learn their parameters (question difficulty, prerequisite links) by pooling answers from many students. Synapse builds a separate map from each student's own uploads, so two students rarely share the same items. Pooling would also mean processing many students' learning data together, which raises the privacy burden.

## Decision

We learn **per person only**. No student's answers are used to tune another student's model.

- The company running the hosted service is the **data controller** for the data it stores.
- A **privacy policy** for the remote server is still needed before launch.

This is a product and privacy choice. GDPR does not forbid pooling; it would require a lawful basis, data minimisation and, if we claimed the pooled data was anonymous, an anonymisation standard that is hard to meet.

*Not legal advice. Jurisdiction (EU GDPR or UK GDPR) still to confirm.*

## Alternatives considered

- **Pool across students:** would let us learn question difficulty, discrimination and prerequisite links from data. Rejected because maps differ per student, and because of the privacy cost.
- **Pool "anonymised" data:** anonymised data falls outside GDPR, but the bar is high: it must not be possible to single out, link or infer a person by reasonably likely means. Learning histories are detailed enough that we should not assume we can meet it.

## Consequences

- Values that need many students to learn (item discrimination, prerequisite strength) **stay hard-coded**. The register marks them as group C.
- Per-student tuning uses empirical Bayes: start from defaults, re-fit from the student's own data ([ADR-0011](0011-uncertainty-tracking.md)).
- Prerequisite edges stay LLM priors, corrected only per student.

## Sources

- GDPR, Article 4(7), definition of "controller": https://eur-lex.europa.eu/eli/reg/2016/679/oj
- GDPR, Article 5(1)(c), data minimisation; Articles 13–14, information to give data subjects (the privacy policy). Same link.
- GDPR, Recital 26: anonymous data is outside the Regulation. Same link.
- Article 29 Working Party, *Opinion 05/2014 on Anonymisation Techniques* (WP216): https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2014/wp216_en.pdf (three tests: singling out, linkability, inference)
- EDPB, *Guidelines 02/2026 on anonymisation*: https://www.edpb.europa.eu/system/files/2026-09/edpb_guidelines_202602_anonymisation_v1_en_0.pdf (said to replace the WP216 criteria; final adoption status **unverified**, check before relying on it)
- Prerequisite discovery normally needs many students' data: Scheines, Silver & Goldin (2014), *Discovering prerequisite relationships among knowledge components*, EDM 2014: https://www.stat.cmu.edu/~brian/nynke/726-2021/week06/HCI%20prereq%20discovery/ScheinesSilverGoldin-EDM2014.pdf
