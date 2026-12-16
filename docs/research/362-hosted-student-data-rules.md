# Data-protection rules for a hosted server that stores student data

[#362](https://github.com/Mosaic-Labs-Dev/vanilla/issues/362) asks which data-protection rules would apply if the project ran an official hosted or sync server that stores student data ([#50](https://github.com/Mosaic-Labs-Dev/vanilla/issues/50)), what they require, and what changes for students under 18. Nothing here applies today: under [ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md) the project runs no server and holds no student data.

*Not legal advice.* This note reads the primary texts and regulator guidance; every point marked **lawyer** needs a qualified review before launch.

**Summary.**

- **Which law applies depends on where the operator is established and whom it offers the service to,** not on where the code is hosted. A UK-established operator is under UK GDPR and the Data Protection Act 2018. Offering the service to people in the EU brings in EU GDPR as well (Article 3(2)), with an EU representative if the operator has no EU establishment (Article 27). The same logic, mirrored, applies to the UK: UK GDPR Article 3(2) covers any operator not established in the UK that offers the service to people in the UK, wherever else it is established. US children's rules (COPPA) apply if the service is directed to, or knowingly collects data from, children under 13.
- **Plan for children.** Vanilla prepares students for specific exams, including school exams such as GCSEs that most students in England sit at 15 to 16. A hosted service is therefore "likely to be accessed by children" (under 18) under the ICO's Children's code, which covers not-for-profit and educational services as long as they count as "economic activity" in a general sense (whether a free, open-source service does is a **lawyer** point). Since 5 February 2026, UK GDPR Article 25(1A) also requires such services to take children's "higher protection matters" into account in their design.
- **The consent age only bites where consent is the lawful basis.** Article 8 (13 in the UK; 16 in EU GDPR unless a member state lowers it, not below 13) governs a child's own consent to an online service. If the core tutoring runs on another basis, such as contract, Article 8 does not set the minimum age for it, but whether a child can enter that contract is national law (**lawyer**).
- **The student model is profiling that is part of the core service.** The Children's code requires profiling options to be off by default, except profiling "essential to the provision of the core service". Choosing the next question from the learner's own answers is that, read narrowly. Anything beyond it (sharing, nudges, optional profiling) must be off by default or absent.
- **Sign-in inherits the provider's age rules.** Google accounts need the holder to be 13 to 16 depending on the country; email-link sign-in has no such gate, so it needs its own age step.

## Sources

All read 2026-12-16.

| Source | What it says (paraphrased unless quoted) | Rating |
|---|---|---|
| EU GDPR, Article 3 ([text](https://gdpr-info.eu/art-3-gdpr/); [official](https://eur-lex.europa.eu/eli/reg/2016/679/oj)) | Applies to processing in the context of an EU establishment, and to processing by a non-EU controller that offers goods or services to people in the EU or monitors their behaviour there | Primary law |
| EU GDPR, Article 8 ([text](https://gdpr-info.eu/art-8-gdpr/)) | Where consent is the basis for an information society service offered directly to a child, the child's consent is valid from 16; below that a parent must give or authorise it. Member states may lower the age, not below 13. The controller must make "reasonable efforts to verify" parental consent | Primary law |
| EU GDPR, Articles 12, 25, 27 and Recital 38 ([official](https://eur-lex.europa.eu/eli/reg/2016/679/oj)) | Notices in clear and plain language, in particular for children (Art. 12); data protection by design and by default (Art. 25); a representative in the Union for non-EU controllers under Art. 3(2) (Art. 27); children merit specific protection (Recital 38). Wording not re-read in this session from the official text, **unverified** | Primary law |
| UK GDPR, Article 3 ([legislation.gov.uk](https://www.legislation.gov.uk/eur/2016/679/article/3)) and Data Protection Act 2018, section 207(1A) ([legislation.gov.uk](https://www.legislation.gov.uk/ukpga/2018/12/section/207)) | Art. 3(2): applies to "the relevant processing of personal data of data subjects who are in the United Kingdom by a controller or processor not established in the United Kingdom", where the processing relates to offering them goods or services or monitoring their behaviour in the UK. s.207(1A): the DPA 2018 applies to UK GDPR processing "by virtue of Article 3 of the UK GDPR" | Primary law |
| UK GDPR, Article 8 ([legislation.gov.uk](https://www.legislation.gov.uk/eur/2016/679/article/8)) | The age is 13. Paragraphs 2A and 2B, inserted from 29 April 2026 by the Children's Wellbeing and Schools Act 2026, let the Secretary of State change it to between 13 and 16 | Primary law |
| Data (Use and Access) Act 2025, section 81 ([legislation.gov.uk](https://www.legislation.gov.uk/ukpga/2025/18/section/81)) | Inserts UK GDPR Article 25(1A)–(1B): providers of information society services likely to be accessed by children must take into account "the children's higher protection matters" when choosing design measures. In force 5 February 2026 (S.I. 2026/82) | Primary law |
| ICO Children's code, [services covered](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/services-covered-by-this-code/) | Applies to information society services likely to be accessed by children, a child being under 18. Covers "not-for-profit apps, games and educational sites, as long as those services can be considered as 'economic activity' in a more general sense", for example services "typically provided on a commercial basis". On territorial scope the page still carries pre-Brexit wording: an EEA-established service without a UK establishment is outside the code, but "the UK regime will apply to services established in the EEA who are targeting UK users" once the UK leaves the EU or the implementation period ends. That period ended on 31 December 2020, so the scope now follows UK GDPR Article 3 (row above); the page's EEA carve-out is outdated | Statutory code (DPA 2018 s.123) |
| ICO Children's code, [15 standards](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/) and [standard 12, profiling](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/12-profiling/) | Standards include best interests, a data protection impact assessment, age-appropriate application, transparency, high-privacy default settings, data minimisation, data sharing, parental controls, profiling and nudge techniques. Profiling options off by default unless there is a compelling reason; the exception for profiling "essential to the provision of the core service" is to be read narrowly | Statutory code |
| FTC, amended COPPA Rule ([Federal Register, 22 April 2025](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule)) | Covers operators of sites or services directed to children under 13, or with actual knowledge of collecting their personal information. Effective 23 June 2025; most changes must be met by 22 April 2026. Changes cover notices, parental consent methods, security, retention and deletion. The detail of each new duty was not read in full, **unverified** | Primary rule |
| Google, [Age requirements on Google Accounts](https://support.google.com/accounts/answer/1350409?hl=en) | Minimum age to manage one's own account: 13 unless listed; for example 14 in Spain and Italy, 15 in France, 16 in Germany, Ireland and the Netherlands. Younger children can have an account a parent manages through Family Link | Provider terms |
| EU GDPR, Articles 15, 17 and 20 ([Art. 15](https://gdpr-info.eu/art-15-gdpr/), [Art. 17](https://gdpr-info.eu/art-17-gdpr/), [Art. 20](https://gdpr-info.eu/art-20-gdpr/)); UK GDPR [Article 17](https://www.legislation.gov.uk/eur/2016/679/article/17) | Art. 15: access, including "a copy of the personal data undergoing processing". Art. 17: erasure, with a ground in 17(1)(f) where "the personal data have been collected in relation to the offer of information society services referred to in Article 8(1)" (same wording in UK GDPR). Art. 20: portability, where processing is based on consent or contract "and the processing is carried out by automated means" | Primary law |
| COPPA Rule, 16 CFR 312.6 ([Cornell LII](https://www.law.cornell.edu/cfr/text/16/312.6); eCFR could not be fetched) | On a parent's request the operator gives a description of the types of information collected from the child, "a means of reviewing any personal information collected from the child", and the chance to refuse further use or collection and "to direct the operator to delete the child's personal information" | Primary rule |
| [GOV.UK, The national curriculum](https://www.gov.uk/national-curriculum) | Key stage 4 (GCSEs) is Years 10 and 11, ages 14 to 16; most students sit GCSEs in Year 11, aged 15 to 16 (as cited in the issue) | Official guidance |

## What each regime requires of a hosted Vanilla

### Who is the controller, and under which law

ADR-0006 names the company running the hosted service as controller. Which law applies follows from that company's establishment and its market:

- **UK-established, offered in the UK:** UK GDPR, DPA 2018 and the Children's code.
- **Also offered to people in the EU:** EU GDPR too, through Article 3(2), with an Article 27 representative unless the company has an EU establishment. Each member state's Article 8 age then applies to its residents.
- **EU-established:** EU GDPR; and, if the service is offered to people in the UK, UK GDPR too through its Article 3(2) (with DPA 2018 s.207(1A)), including Article 25(1A) and the Children's code. The ICO's "services covered" page still says the code does not reach an EEA-established service without a UK establishment, but that is pre-Brexit wording written for before the implementation period ended on 31 December 2020; whether the operator would also need a UK representative (UK GDPR Article 27) is a **lawyer** point.
- **Available in the US:** COPPA only if the service is directed to children under 13 or the operator knows it is collecting their data.

Which of these the project's operator would be is not decided (**lawyer**). The note does not cover the EU AI Act, which is tracked in [#366](https://github.com/Mosaic-Labs-Dev/vanilla/issues/366).

### Lawful basis

GDPR needs a lawful basis for each purpose. Running the tutoring a student signs up for fits "performance of a contract" or "legitimate interests" better than consent, because the service cannot work without the processing. Whether a contract with a 13 to 17 year old is valid, and which basis a regulator would accept for children, is national law and practice (**lawyer**). Any processing that relies on consent (for example optional emails) follows Article 8's ages.

### Children: age, consent and design

- **Likely to be accessed by children:** yes, because exam preparation for school qualifications is a core use. The Children's code and UK GDPR Article 25(1A) therefore apply if the service is offered in the UK.
- **Age-appropriate application:** [standard 3](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/3-age-appropriate-application/) lets a service either establish users' ages with a level of certainty matched to the risk, or apply the code's standards to all users. Applying them to everyone avoids collecting age evidence and fits a small service.
- **Under 13:** a parent must consent where consent is the basis (UK and EU), and COPPA requires verifiable parental consent if the service is directed to, or knowingly used by, under-13s in the US. Not offering the hosted service to under-13s at first avoids building parental-consent flows; it still needs an age step and a way to act on learning that a user is under 13.
- **Profiling:** the per-student model that picks questions is part of the core service. No optional profiling, behavioural advertising or cross-student pooling (ADR-0006 already forbids pooling).
- **Defaults, sharing and nudges:** high-privacy defaults, no sharing of learner data with third parties beyond the student's own model provider, and no design that nudges children to give up privacy or study against their interests.
- **Transparency:** a privacy notice and in-product explanations a child can understand (Article 12; code standard 4).
- **DPIA:** a data protection impact assessment before launch (code standard 2).

### Sign-in

ADR-0061 plans Google sign-in or an email link, and stores the email address.

- Google sign-in inherits Google's age rules (13 to 16 by country). A child below that age may have a Family Link account; whether a third-party service can rely on Google's parental supervision is **unverified**.
- Email-link sign-in has no age gate of its own, so it needs an age step if the service excludes any ages.
- Storing the email when a student signs in by email link is minimal and justified for account recovery, as ADR-0061 says.

### Notices, export and deletion

ADR-0061 already plans a privacy policy, export and account deletion. What each regime asks of them:

- **Notices (GDPR Articles 13 and 14, Article 12):** the privacy notice names the controller, purposes, lawful basis per purpose, retention and the student's rights, in language a child can follow (code standard 4).
- **Access and export (Articles 15 and 20):** a student can get a copy of their data (Art. 15(3)). Portability in a machine-readable format applies to data processed by automated means on consent or contract (Art. 20(1)); if the core tutoring runs on legitimate interests instead, Art. 20 does not strictly apply, but ADR-0061's export covers it anyway.
- **Deletion (Article 17):** account deletion covers the right to erasure. Article 17(1)(f) adds a ground for data collected from a child under Article 8(1), that is, on a child's consent to an information society service, which matters for any consent-based processing of 13 to 17 year olds; Recital 65 explains it as covering people who consented as children and later want the data removed (wording not re-read here, **unverified**).
- **COPPA (16 CFR 312.6):** if the service ever serves under-13s in the US, a parent can ask what types of data were collected, review it, stop further use or collection, and have it deleted. With no hosted service for under-13s at first (ADR-0127), this applies only to data collected before the operator learns a user is under 13, which it should delete.

## What is unclear

- Which operator and jurisdiction (**lawyer**).
- The lawful basis for core processing for 13 to 17 year olds, and contract capacity by country (**lawyer**).
- Whether the Secretary of State will use the new power to raise the UK Article 8 age above 13.
- The detail of the 2025 COPPA amendments (read at summary level only).
- Self-hosters who serve other students become controllers of that data. That is outside this issue; the self-hosting guide may need a note.
