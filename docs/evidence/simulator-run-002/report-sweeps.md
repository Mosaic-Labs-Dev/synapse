# Selector simulation results

560 runs. Marks are expected marks out of 100 on the held-out real paper.

## Verdicts (paired difference in exam marks, 95% interval)

### ADR-0051 beats FSRS due-only: PASSES (better in 1 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | 15.58 | 12.42 to 18.74 | better |

### ADR-0053 sampling beats point estimates: PASSES (better in 1 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | 2.19 | 0.37 to 4.00 | better |

### ADR-0065 teaching and switching costs help: does not pass (better in 0 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | -1.23 | -3.43 to 0.98 | tie |

### ADR-0066 per-format gains help: PASSES (better in 1 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | 4.81 | 2.55 to 7.06 | better |

## Every rule, per cell

| Cell | n | Mean marks | Worst 10% | Median min to 10 | Median min to 20 | Minutes studied | Sessions ending on a win | Marks 30 days after | Lessons / reviews / questions | Mean hops | Calibration error |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| matched | 21 days | flat-format-gains | breaks fixed | fatigue as run 001 | 16 | 13.36 | 3.84 | 868 | – | 1104 | 59% | 9.72 | 47 / 103 / 205 | 2.29 | 0.219 |
| matched | 21 days | flat-format-gains | breaks fixed | learning step 0.09 | 16 | 14.35 | 3.17 | 954 | – | 1097 | 68% | 10.36 | 49 / 104 / 203 | 2.32 | 0.221 |
| matched | 21 days | flat-format-gains | breaks fixed | learning step 0.48 | 16 | 19.12 | 5.92 | 520 | – | 1089 | 74% | 13.67 | 51 / 100 / 200 | 2.35 | 0.221 |
| matched | 21 days | flat-format-gains | breaks fixed | post-lesson 45% | 16 | 11.62 | 6.11 | – | – | 1097 | 60% | 8.40 | 47 / 98 / 200 | 2.28 | 0.221 |
| matched | 21 days | flat-format-gains | breaks fixed | post-lesson 55% | 16 | 13.83 | 5.89 | 1028 | – | 1102 | 63% | 10.17 | 48 / 104 / 202 | 2.26 | 0.213 |
| matched | 21 days | flat-format-gains | breaks fixed | post-lesson 75% | 16 | 20.64 | 12.51 | 482 | – | 1083 | 79% | 14.87 | 51 / 102 / 198 | 2.39 | 0.216 |
| matched | 21 days | flat-format-gains | breaks fixed | wrong-answer share 0.5 | 16 | 14.70 | 3.15 | 680 | – | 1085 | 68% | 10.60 | 48 / 108 / 207 | 2.24 | 0.217 |
| matched | 21 days | fsrs-due | breaks fixed | fatigue as run 001 | 16 | 2.58 | 0.00 | – | – | 1092 | 69% | 2.19 | 21 / 122 / 154 | 2.42 | 0.192 |
| matched | 21 days | fsrs-due | breaks fixed | learning step 0.09 | 16 | 2.41 | 0.00 | – | – | 1088 | 80% | 1.83 | 24 / 120 / 152 | 2.43 | 0.203 |
| matched | 21 days | fsrs-due | breaks fixed | learning step 0.48 | 16 | 4.97 | 0.00 | – | – | 1065 | 88% | 4.03 | 29 / 113 / 151 | 2.42 | 0.241 |
| matched | 21 days | fsrs-due | breaks fixed | post-lesson 45% | 16 | 1.94 | 0.00 | – | – | 1093 | 72% | 1.59 | 19 / 123 / 151 | 2.39 | 0.185 |
| matched | 21 days | fsrs-due | breaks fixed | post-lesson 55% | 16 | 2.80 | 0.00 | – | – | 1102 | 78% | 2.41 | 21 / 126 / 155 | 2.37 | 0.190 |
| matched | 21 days | fsrs-due | breaks fixed | post-lesson 75% | 16 | 5.54 | 0.00 | – | – | 1069 | 91% | 4.48 | 32 / 114 / 152 | 2.54 | 0.252 |
| matched | 21 days | fsrs-due | breaks fixed | wrong-answer share 0.5 | 16 | 3.08 | 0.00 | – | – | 1091 | 79% | 2.39 | 24 / 120 / 153 | 2.45 | 0.208 |
| matched | 21 days | full-v1 | breaks fixed | fatigue as run 001 | 16 | 18.17 | 5.10 | 614 | – | 1099 | 65% | 13.41 | 57 / 91 / 182 | 2.45 | 0.222 |
| matched | 21 days | full-v1 | breaks fixed | learning step 0.09 | 16 | 20.84 | 6.33 | 486 | 1014 | 1079 | 79% | 15.07 | 58 / 89 / 182 | 2.49 | 0.228 |
| matched | 21 days | full-v1 | breaks fixed | learning step 0.48 | 16 | 25.41 | 9.31 | 468 | 945 | 1096 | 78% | 18.47 | 60 / 91 / 180 | 2.50 | 0.235 |
| matched | 21 days | full-v1 | breaks fixed | post-lesson 45% | 16 | 15.23 | 5.95 | 825 | – | 1077 | 64% | 11.27 | 55 / 91 / 185 | 2.38 | 0.217 |
| matched | 21 days | full-v1 | breaks fixed | post-lesson 55% | 16 | 19.86 | 9.74 | 664 | – | 1091 | 78% | 14.39 | 59 / 96 / 185 | 2.46 | 0.213 |
| matched | 21 days | full-v1 | breaks fixed | post-lesson 75% | 16 | 28.78 | 17.26 | 354 | 811 | 1077 | 86% | 21.06 | 63 / 83 / 174 | 2.51 | 0.243 |
| matched | 21 days | full-v1 | breaks fixed | wrong-answer share 0.5 | 16 | 21.75 | 6.14 | 516 | 1094 | 1071 | 80% | 15.44 | 59 / 93 / 183 | 2.44 | 0.222 |
| matched | 21 days | greedy-no-sampling | breaks fixed | fatigue as run 001 | 16 | 15.98 | 4.67 | 866 | – | 1075 | 74% | 12.03 | 51 / 126 / 228 | 1.69 | 0.175 |
| matched | 21 days | greedy-no-sampling | breaks fixed | learning step 0.09 | 16 | 17.65 | 5.06 | 578 | – | 1070 | 79% | 12.61 | 50 / 117 / 221 | 1.73 | 0.185 |
| matched | 21 days | greedy-no-sampling | breaks fixed | learning step 0.48 | 16 | 21.46 | 6.57 | 341 | 1383 | 1069 | 89% | 15.45 | 53 / 111 / 218 | 1.74 | 0.191 |
| matched | 21 days | greedy-no-sampling | breaks fixed | post-lesson 45% | 16 | 14.14 | 6.30 | 1042 | – | 1068 | 70% | 9.78 | 48 / 127 / 226 | 1.67 | 0.177 |
| matched | 21 days | greedy-no-sampling | breaks fixed | post-lesson 55% | 16 | 17.66 | 7.62 | 870 | – | 1065 | 83% | 13.03 | 50 / 122 / 224 | 1.66 | 0.182 |
| matched | 21 days | greedy-no-sampling | breaks fixed | post-lesson 75% | 16 | 24.12 | 11.92 | 416 | 1096 | 1042 | 89% | 17.80 | 55 / 111 / 214 | 1.79 | 0.206 |
| matched | 21 days | greedy-no-sampling | breaks fixed | wrong-answer share 0.5 | 16 | 18.25 | 5.12 | 578 | 1357 | 1063 | 80% | 12.83 | 51 / 116 / 219 | 1.75 | 0.190 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | fatigue as run 001 | 16 | 19.39 | 4.29 | 499 | 1312 | 1091 | 67% | 13.93 | 59 / 63 / 143 | 2.84 | 0.224 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | learning step 0.09 | 16 | 22.33 | 3.18 | 507 | 1179 | 1078 | 73% | 16.20 | 59 / 66 / 143 | 2.82 | 0.241 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | learning step 0.48 | 16 | 24.86 | 8.37 | 520 | 948 | 1078 | 75% | 18.44 | 61 / 64 / 140 | 2.86 | 0.244 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | post-lesson 45% | 16 | 14.52 | 5.27 | 941 | – | 1103 | 64% | 10.18 | 58 / 67 / 144 | 2.85 | 0.220 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | post-lesson 55% | 16 | 19.25 | 6.36 | 663 | – | 1078 | 69% | 13.87 | 58 / 69 / 143 | 2.84 | 0.214 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | post-lesson 75% | 16 | 26.31 | 11.19 | 436 | 731 | 1076 | 84% | 19.57 | 61 / 67 / 143 | 2.82 | 0.261 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | wrong-answer share 0.5 | 16 | 22.74 | 3.22 | 507 | 968 | 1079 | 74% | 16.68 | 60 / 64 / 141 | 2.85 | 0.237 |
