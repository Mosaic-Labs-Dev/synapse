# What did consensus improve in the grading study?

**The remaining grades were more accurate as more answers were set aside.**
A measure of agreement over repeated calls cannot supply the weight for one model's self-reported confidence. Keep [the calibration question](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242) open.

## Citation and access

Haotian Deng, Chris Farber, Jiyoon Lee and David Tang (2025).
[*Rubric-Conditioned LLM Grading: Alignment, Uncertainty, and Robustness*](https://arxiv.org/abs/2601.08843v1).
arXiv preprint 2601.08843v1, cs.CL, 21 December 2025. The [archived text header][header] gives the version date. The [archived announcement][rss] gives the same title and authors and an announcement date of 15 January 2026. Both dates fit the record. Use 2025 when citing the manuscript in [#451](https://github.com/Mosaic-Labs-Dev/vanilla/issues/451).

Checked 16 December 2026 using the archived manuscript text, the archived arXiv feed and the authors' public scripts. Direct arXiv access was unavailable. The feed lists CC BY 4.0. All four authors list Purdue University. The work used its model service. Funding and competing interests remain unverified. Peer review has not been established.

## What the comparison measures

The [methods and results][results] describe Qwen 2.5-72B Instruct grading science short answers in SciEntsBank. Binary accuracy was 76% with Cohen's kappa 0.51. With five labels these fell to 57% and 0.34. These are separate from the consensus experiment.

The [experiment script][script] requests 500 examples and ten votes per answer. The [evaluation code][code] divides the largest vote count by the requested number of runs, then keeps answers that meet the threshold. It calculates accuracy on that subset. The paper reports these endpoints as the threshold rises from 0.55 to 0.95.

| Labels | Retained accuracy | Share of answers retained |
|---|---|---|
| Two | 77.4% to 81.1% | 98.2% to 85.6% |
| Five | 59.3% to 64.1% | 92.8% to 54% |

With five labels nearly half the answers need another path at the higher threshold. A system could improve the reported accuracy simply by sending difficult answers elsewhere. Include the cost and outcome of those referrals. The public script establishes the requested sample size. Raw votes, exact executed sample and independence of completions were unavailable for replication.

The [perturbation results][results] also cut against treating every wording change as equivalent. Paraphrase had negligible or slightly positive effects. Automatic substitutions were more disruptive. An [example in Appendix B][example] changes the device in the answer from a motor to an alarm. A changed grade there can reflect changed meaning. Testing repeatability needs the same response and prompt.

## Application to Synapse

**Moderate evidence** for testing accuracy alongside coverage in a comparable short-answer task. **Weak evidence** for a per-part update rule. The study uses one model and categorical science labels. It does not compare subsequent learning, fractional rubric marks or learner-specific calibration.

The [free-text marker at 0afa790][marker] requests a confidence with each judgement and applies no weight. [C29][c29] is unresolved. The [proposed marking audit][audit] and [held-out test](https://github.com/Mosaic-Labs-Dev/vanilla/issues/255) address the gap. Record self-ratings, repeated-call consensus and human agreement separately. Measure retained accuracy and coverage against independently marked parts before considering any weighting rule.

[header]: https://github.com/terrifickid/mixdown2/blob/1e751de7e75b0085d0e3940c1b9bc8d9d48f4121/research/papers/2601.08843_rubric-conditioned-llm-grading-alignment-uncertainty-and-robustn.txt#L1-L53
[rss]: https://github.com/Luvata/arxive/blob/0caea4ac916f865b88c688642f88025c449240f9/xml/2026-01-16-cs-cl.xml#L126-L137
[results]: https://github.com/terrifickid/mixdown2/blob/1e751de7e75b0085d0e3940c1b9bc8d9d48f4121/research/papers/2601.08843_rubric-conditioned-llm-grading-alignment-uncertainty-and-robustn.txt#L147-L226
[script]: https://github.com/PROgram52bc/CS577_llm_judge/blob/13e7900dffb28678947e469c1a901890ded9a88f/run_plot_C_consensus.sh#L7-L29
[code]: https://github.com/PROgram52bc/CS577_llm_judge/blob/13e7900dffb28678947e469c1a901890ded9a88f/llm_judge/experiments/scientsbank_kappa.py#L989-L1029
[example]: https://github.com/terrifickid/mixdown2/blob/1e751de7e75b0085d0e3940c1b9bc8d9d48f4121/research/papers/2601.08843_rubric-conditioned-llm-grading-alignment-uncertainty-and-robustn.txt#L445-L469
[marker]: https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa790/packages/core/src/marking/free-text.ts#L10-L20
[c29]: https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa790/docs/parameters.md#c29
[audit]: https://github.com/Mosaic-Labs-Dev/vanilla/blob/3b6220c/docs/research/164-marking-agreement.md
