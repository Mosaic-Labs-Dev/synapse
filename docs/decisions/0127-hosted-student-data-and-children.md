# ADR-0127: Plan the hosted server for children and for the operator's jurisdiction

- **Status:** Proposed (pending human review in [#362](https://github.com/Mosaic-Labs-Dev/vanilla/issues/362))
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** in part, [ADR-0006](0006-per-student-data-only.md) (the jurisdiction note); in part, [ADR-0061](0061-student-sign-in.md) (the privacy section, by adding age and children rules it did not cover; its decisions stand)
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0068](0068-local-and-self-hosted-only-for-now.md) defers any server run by the project. If one is revived ([#50](https://github.com/Mosaic-Labs-Dev/vanilla/issues/50)), it would store learner records. ADR-0006 left the jurisdiction open ("EU GDPR or UK GDPR"), and no ADR covered students under 18, although Vanilla prepares students for school exams such as GCSEs. The [research note](../research/362-hosted-student-data-rules.md) reads the primary texts.

*Not legal advice.* Points marked **lawyer** need a qualified review before launch.

## Decision (proposed)

Before a hosted or sync server stores any student data:

1. **Jurisdiction follows the operator, not the code.** The operator's establishment and the places it offers the service decide the law: UK GDPR and the Data Protection Act 2018 for a UK operator, or for any operator offering the service to people in the UK (UK GDPR Article 3(2), DPA 2018 s.207(1A)), including an EU-established one; EU GDPR as well when offered to people in the EU (Article 3(2)), with an Article 27 representative if the operator has no EU establishment; COPPA if the service is directed to, or knowingly used by, children under 13 in the US. The operator and its jurisdictions are recorded in the privacy policy (**lawyer**).
2. **Treat the service as likely to be accessed by children** (under 18), and apply the ICO Children's code standards and UK GDPR Article 25(1A)'s "children's higher protection matters" to **all users**, rather than collecting age evidence to tell children apart.
3. **Do not offer the hosted service to children under 13 at first.** This avoids parental-consent flows under Article 8 and COPPA. Sign-in includes an age step (Google's own age rules cover Google sign-in only), and the operator acts on learning that a user is under 13. Offering it to younger children later needs a new ADR with a parental-consent design.
4. **Base the core tutoring on a lawful basis other than consent** where a lawyer confirms one fits, so Article 8's consent ages govern only optional, consent-based processing (**lawyer**: basis and contract capacity for 13 to 17 year olds by country).
5. **Profiling is limited to the core service.** The per-student model that picks questions is the service the student asked for. No optional profiling, behavioural advertising, cross-student pooling ([ADR-0006](0006-per-student-data-only.md)), or design that nudges students to share more or study against their interests.
6. **High-privacy defaults and child-readable notices.** No sharing of learner data beyond the student's own model provider; a privacy notice and in-product explanations a 13 year old can follow (GDPR Article 12).
7. **A data protection impact assessment** before launch (Children's code standard 2).

ADR-0061's sign-in, minimal storage (account ID, study data, and the email address when signing in by email link), export and deletion are unchanged. The research note maps them to GDPR Articles 13 to 15, 17 and 20 and COPPA's parent rights (16 CFR 312.6).

## Alternatives considered

- **Adults only (18+):** simplest legally, but excludes the main school-exam users, and the code may still apply if children are likely to use the service anyway.
- **Verify every user's age:** lets children-only rules apply to children only, but collects age evidence the service otherwise does not need.
- **Serve under-13s with parental consent from launch:** widest reach, but needs verifiable parental consent under COPPA and "reasonable efforts" under Article 8(2), and more design work.

## Consequences

- Sign-in ([ADR-0061](0061-student-sign-in.md)) gains an age step and an under-13 path that does not store a learner record.
- The privacy policy named in ADR-0006 and ADR-0061 names the operator, its jurisdictions, the lawful basis per purpose and the child-protection measures.
- ADR-0006 gets an "in part" Superseded-by link for its jurisdiction note; ADR-0061 gets one for its privacy section, which this ADR extends rather than reverses. Their other decisions stand.
- Self-hosters who serve other students are controllers of that data; that is outside this ADR.

## Sources

- [Research note for #362](../research/362-hosted-student-data-rules.md), with dated links to each text.
- EU GDPR Articles 3, 8, 12, 25, 27 and Recital 38: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- UK GDPR Articles 3 and 8: https://www.legislation.gov.uk/eur/2016/679/article/3, https://www.legislation.gov.uk/eur/2016/679/article/8
- Data Protection Act 2018, s.207: https://www.legislation.gov.uk/ukpga/2018/12/section/207
- Data (Use and Access) Act 2025, s.81: https://www.legislation.gov.uk/ukpga/2025/18/section/81
- ICO Children's code, services covered and standard 12: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/
- FTC COPPA Rule, as amended 22 April 2025: https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule
- Google account age requirements: https://support.google.com/accounts/answer/1350409?hl=en
- The choices in points 2, 3 and 5 to 7 are team judgement, **unverified** by a lawyer.
