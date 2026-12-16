# Selector simulation results

864 runs. Marks are expected marks out of 100 on the held-out real paper.

## Verdicts (paired difference in exam marks, 95% interval)

### ADR-0051 beats FSRS due-only: PASSES (better in 1 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | 14.41 | 11.40 to 17.42 | better |

### C37 version 1 beats version 0: PASSES (better in 1 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | 6.45 | 4.25 to 8.65 | better |

### ADR-0053 sampling beats point estimates: does not pass (better in 0 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | -1.11 | -2.29 to 0.08 | tie |

### ADR-0065 teaching and switching costs help: PASSES (better in 1 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | 11.47 | 9.18 to 13.77 | better |

### ADR-0066 per-format gains help: PASSES (better in 1 of 1 cells, worse in 0)

| Student model and scenario | n | Difference | 95% interval | Result |
| --- | --- | --- | --- | --- |
| matched | 21 days | 16 | 4.46 | 3.14 to 5.79 | better |

## Every rule, per cell

| Cell | n | Mean marks | Worst 10% | Median min to 10 | Median min to 20 | Minutes studied | Sessions ending on a win | Marks 30 days after | Lessons / reviews / questions | Mean hops | Calibration error |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| matched | 21 days | flat-format-gains | breaks fixed | double expertise reversal | 16 | 4.36 | 0.47 | – | – | 952 | 12% | 2.86 | 48 / 91 / 248 | 2.21 | 0.267 |
| matched | 21 days | flat-format-gains | breaks fixed | learning step 0.03 | 16 | 3.86 | 0.43 | – | – | 951 | 11% | 2.66 | 47 / 77 / 244 | 2.21 | 0.275 |
| matched | 21 days | flat-format-gains | breaks fixed | learning step 0.3 | 16 | 5.76 | 1.35 | – | – | 957 | 13% | 3.78 | 49 / 89 / 246 | 2.20 | 0.255 |
| matched | 21 days | flat-format-gains | breaks fixed | lesson gain 0.1 | 16 | 3.74 | 0.15 | – | – | 953 | 10% | 2.50 | 46 / 85 / 255 | 2.11 | 0.269 |
| matched | 21 days | flat-format-gains | breaks fixed | lesson gain 0.5 | 16 | 4.90 | 0.32 | – | – | 957 | 12% | 3.32 | 49 / 81 / 243 | 2.24 | 0.263 |
| matched | 21 days | flat-format-gains | breaks fixed | lesson gain 1.5 | 16 | 11.07 | 4.19 | – | – | 958 | 17% | 7.56 | 53 / 105 / 246 | 2.24 | 0.225 |
| matched | 21 days | flat-format-gains | breaks fixed | no expertise reversal | 16 | 4.23 | 0.40 | – | – | 953 | 9% | 2.87 | 47 / 95 / 257 | 2.13 | 0.260 |
| matched | 21 days | flat-format-gains | breaks fixed | wrong-answer share 0 | 16 | 3.86 | 0.43 | – | – | 953 | 10% | 2.62 | 48 / 74 / 246 | 2.20 | 0.278 |
| matched | 21 days | flat-format-gains | breaks fixed | wrong-answer share 1 | 16 | 4.70 | 1.57 | – | – | 953 | 15% | 3.22 | 49 / 91 / 250 | 2.18 | 0.265 |
| matched | 21 days | fsrs-due | breaks fixed | double expertise reversal | 16 | 0.48 | 0.00 | – | – | 949 | 16% | 0.43 | 15 / 141 / 198 | 1.95 | 0.130 |
| matched | 21 days | fsrs-due | breaks fixed | learning step 0.03 | 16 | 0.48 | 0.00 | – | – | 945 | 11% | 0.44 | 14 / 134 / 205 | 1.62 | 0.127 |
| matched | 21 days | fsrs-due | breaks fixed | learning step 0.3 | 16 | 0.79 | 0.00 | – | – | 949 | 15% | 0.69 | 17 / 146 / 197 | 2.05 | 0.141 |
| matched | 21 days | fsrs-due | breaks fixed | lesson gain 0.1 | 16 | 0.48 | 0.00 | – | – | 946 | 13% | 0.44 | 14 / 134 / 201 | 1.65 | 0.124 |
| matched | 21 days | fsrs-due | breaks fixed | lesson gain 0.5 | 16 | 0.78 | 0.00 | – | – | 950 | 16% | 0.68 | 16 / 141 / 197 | 1.97 | 0.132 |
| matched | 21 days | fsrs-due | breaks fixed | lesson gain 1.5 | 16 | 1.12 | 0.00 | – | – | 951 | 21% | 0.97 | 23 / 150 / 196 | 2.28 | 0.157 |
| matched | 21 days | fsrs-due | breaks fixed | no expertise reversal | 16 | 0.46 | 0.00 | – | – | 948 | 14% | 0.41 | 14 / 138 / 200 | 1.78 | 0.128 |
| matched | 21 days | fsrs-due | breaks fixed | wrong-answer share 0 | 16 | 0.47 | 0.00 | – | – | 943 | 14% | 0.42 | 14 / 133 / 206 | 1.62 | 0.131 |
| matched | 21 days | fsrs-due | breaks fixed | wrong-answer share 1 | 16 | 0.48 | 0.00 | – | – | 949 | 14% | 0.42 | 15 / 143 / 197 | 2.00 | 0.129 |
| matched | 21 days | full-v0 | breaks fixed | double expertise reversal | 16 | 2.82 | 0.50 | – | – | 944 | 22% | 1.90 | 32 / 410 / 472 | 1.19 | 0.140 |
| matched | 21 days | full-v0 | breaks fixed | learning step 0.03 | 16 | 2.49 | 0.36 | – | – | 945 | 24% | 1.60 | 34 / 366 / 437 | 1.29 | 0.151 |
| matched | 21 days | full-v0 | breaks fixed | learning step 0.3 | 16 | 3.49 | 0.57 | – | – | 943 | 23% | 2.36 | 32 / 399 / 458 | 1.26 | 0.145 |
| matched | 21 days | full-v0 | breaks fixed | lesson gain 0.1 | 16 | 1.74 | 0.00 | – | – | 945 | 19% | 1.21 | 33 / 367 / 437 | 1.21 | 0.153 |
| matched | 21 days | full-v0 | breaks fixed | lesson gain 0.5 | 16 | 3.88 | 1.04 | – | – | 940 | 26% | 2.51 | 32 / 363 / 425 | 1.42 | 0.152 |
| matched | 21 days | full-v0 | breaks fixed | lesson gain 1.5 | 16 | 9.08 | 3.09 | – | – | 942 | 37% | 6.16 | 31 / 403 / 446 | 1.44 | 0.126 |
| matched | 21 days | full-v0 | breaks fixed | no expertise reversal | 16 | 2.43 | 0.27 | – | – | 945 | 20% | 1.57 | 34 / 348 / 420 | 1.32 | 0.157 |
| matched | 21 days | full-v0 | breaks fixed | wrong-answer share 0 | 16 | 2.51 | 0.22 | – | – | 946 | 25% | 1.61 | 35 / 381 / 453 | 1.25 | 0.148 |
| matched | 21 days | full-v0 | breaks fixed | wrong-answer share 1 | 16 | 2.27 | 0.12 | – | – | 941 | 28% | 1.47 | 30 / 417 / 475 | 1.16 | 0.137 |
| matched | 21 days | full-v1 | breaks fixed | double expertise reversal | 16 | 4.65 | 0.44 | – | – | 958 | 13% | 2.96 | 57 / 78 / 228 | 2.22 | 0.266 |
| matched | 21 days | full-v1 | breaks fixed | learning step 0.03 | 16 | 4.01 | 0.21 | – | – | 958 | 11% | 2.69 | 57 / 79 / 231 | 2.16 | 0.270 |
| matched | 21 days | full-v1 | breaks fixed | learning step 0.3 | 16 | 5.65 | 0.33 | – | – | 952 | 14% | 3.74 | 59 / 76 / 219 | 2.26 | 0.267 |
| matched | 21 days | full-v1 | breaks fixed | lesson gain 0.1 | 16 | 3.93 | 0.23 | – | – | 959 | 12% | 2.67 | 56 / 88 / 240 | 2.06 | 0.273 |
| matched | 21 days | full-v1 | breaks fixed | lesson gain 0.5 | 16 | 5.34 | 0.66 | – | – | 955 | 12% | 3.64 | 58 / 85 / 229 | 2.20 | 0.258 |
| matched | 21 days | full-v1 | breaks fixed | lesson gain 1.5 | 16 | 15.53 | 6.54 | 420 | – | 960 | 24% | 10.72 | 64 / 97 / 222 | 2.41 | 0.222 |
| matched | 21 days | full-v1 | breaks fixed | no expertise reversal | 16 | 4.71 | 0.24 | – | – | 958 | 12% | 3.19 | 57 / 73 / 226 | 2.23 | 0.275 |
| matched | 21 days | full-v1 | breaks fixed | wrong-answer share 0 | 16 | 4.15 | 0.20 | – | – | 957 | 12% | 2.85 | 57 / 76 / 229 | 2.20 | 0.273 |
| matched | 21 days | full-v1 | breaks fixed | wrong-answer share 1 | 16 | 4.81 | 0.30 | – | – | 956 | 10% | 3.17 | 57 / 74 / 223 | 2.25 | 0.275 |
| matched | 21 days | greedy-no-sampling | breaks fixed | double expertise reversal | 16 | 5.66 | 1.18 | – | – | 947 | 10% | 3.87 | 51 / 112 / 310 | 1.16 | 0.155 |
| matched | 21 days | greedy-no-sampling | breaks fixed | learning step 0.03 | 16 | 5.12 | 1.49 | – | – | 949 | 10% | 3.59 | 49 / 118 / 319 | 1.12 | 0.158 |
| matched | 21 days | greedy-no-sampling | breaks fixed | learning step 0.3 | 16 | 6.97 | 1.55 | – | – | 952 | 11% | 4.69 | 53 / 130 / 312 | 1.18 | 0.157 |
| matched | 21 days | greedy-no-sampling | breaks fixed | lesson gain 0.1 | 16 | 4.38 | 0.64 | – | – | 949 | 9% | 3.09 | 49 / 111 / 311 | 1.14 | 0.162 |
| matched | 21 days | greedy-no-sampling | breaks fixed | lesson gain 0.5 | 16 | 6.18 | 1.94 | – | – | 947 | 11% | 4.25 | 51 / 140 / 313 | 1.20 | 0.148 |
| matched | 21 days | greedy-no-sampling | breaks fixed | lesson gain 1.5 | 16 | 16.63 | 5.78 | 478 | – | 953 | 20% | 11.21 | 58 / 137 / 295 | 1.41 | 0.167 |
| matched | 21 days | greedy-no-sampling | breaks fixed | no expertise reversal | 16 | 5.05 | 0.48 | – | – | 951 | 10% | 3.54 | 50 / 109 / 313 | 1.14 | 0.154 |
| matched | 21 days | greedy-no-sampling | breaks fixed | wrong-answer share 0 | 16 | 5.02 | 1.48 | – | – | 949 | 10% | 3.58 | 48 / 110 / 326 | 1.08 | 0.164 |
| matched | 21 days | greedy-no-sampling | breaks fixed | wrong-answer share 1 | 16 | 6.26 | 2.00 | – | – | 950 | 11% | 4.23 | 51 / 119 / 309 | 1.17 | 0.153 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | double expertise reversal | 16 | 4.06 | 1.00 | – | – | 933 | 6% | 2.85 | 0 / 98 / 312 | 2.68 | 0.269 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | learning step 0.03 | 16 | 3.29 | 0.66 | – | – | 933 | 4% | 2.46 | 0 / 99 / 314 | 2.64 | 0.273 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | learning step 0.3 | 16 | 5.48 | 2.03 | – | – | 933 | 6% | 3.88 | 0 / 118 / 322 | 2.61 | 0.261 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | lesson gain 0.1 | 16 | 4.06 | 1.00 | – | – | 933 | 6% | 2.85 | 0 / 98 / 312 | 2.68 | 0.269 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | lesson gain 0.5 | 16 | 4.06 | 1.00 | – | – | 933 | 6% | 2.85 | 0 / 98 / 312 | 2.68 | 0.269 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | lesson gain 1.5 | 16 | 4.06 | 1.00 | – | – | 933 | 6% | 2.85 | 0 / 98 / 312 | 2.68 | 0.269 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | no expertise reversal | 16 | 4.06 | 1.00 | – | – | 933 | 6% | 2.85 | 0 / 98 / 312 | 2.68 | 0.269 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | wrong-answer share 0 | 16 | 3.26 | 0.63 | – | – | 933 | 5% | 2.29 | 0 / 97 / 314 | 2.64 | 0.273 |
| matched | 21 days | no-teaching-switch-costs | breaks fixed | wrong-answer share 1 | 16 | 4.24 | 1.25 | – | – | 932 | 9% | 2.95 | 0 / 105 / 314 | 2.65 | 0.267 |
