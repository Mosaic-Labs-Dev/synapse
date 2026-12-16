# Time and memory limits for running a student's code answer

[#441](https://github.com/Mosaic-Labs-Dev/vanilla/issues/441) asks for the CPU time, wall-clock time and memory limits used when a student's code answer and its tests run ([#106](https://github.com/Mosaic-Labs-Dev/vanilla/issues/106)). No rows exist for them yet. A limit that is too low cuts off correct solutions. A limit that is too high lets runaway code tie up a laptop or a self-hosted server ([ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md)).

**Recommendation, proposed pending human review.** Set limits per item from the item's reference solution, not as one global number. Use a CPU limit as the main limit, a looser wall-clock limit as a backstop for code that sleeps or waits, and a memory limit measured above the runtime's own footprint. The multiples and the absolute ceilings have no evidence yet, so they are new parameter rows [C83](../parameters.md#c83), [C84](../parameters.md#c84) and [C85](../parameters.md#c85), all **TBD**. #106 already requires failure while limits are unset, which stays the behaviour until they are measured. A run cut off by a limit is not evidence about which rubric item was wrong ([ADR-0039](../decisions/0039-per-item-marking.md)); how it maps to a score is #442.

## How established judges set limits

| Source | Type | What it does | Bears on |
|---|---|---|---|
| [Judge0 CE documentation](https://ce.judge0.com/), submission attributes and configuration | Vendor documentation of an open-source judge; read 2026-12-16 | Defaults on the public instance: CPU time 2 s (max 15), extra CPU time 0.5 s (max 2), wall time 5 s (max 20), memory 128,000 KB (max 256,000), stack 64,000 KB, 60 processes or threads. It recommends the CPU limit as the main limit and a much higher wall limit to stop sleeping programs | Shows the CPU-plus-wall pattern. Its numbers suit short judge problems on a server; they are not laptop defaults |
| [DOMjudge manual](https://www.domjudge.org/docs/manual/main/judging.html), "Enforcement of time limits" | Documentation of an open-source contest judge | Enforces limits "primarily in CPU time", with a looser wall-clock limit as a backstop. Limits are set per problem and scaled by a per-language time factor (default 1). A hard limit sits above the soft limit by a configurable absolute and relative overshoot. Notes the Java VM uses about 300 MB, which counts against the memory limit | Supports per-problem limits, per-language allowance, and an overshoot margin. Gives no default margin |
| [Node.js `vm` documentation](https://nodejs.org/api/vm.html) | Official documentation | The `vm` module "is not a security mechanism" and must not run untrusted code | Limits only hold inside a real isolation boundary, chosen in #407 |

## Runtime floor measured here

To see how much of a limit the runtime itself uses, I timed empty programs and a one-million-element sort, 20 runs each, with `os.wait4` resource usage, on a 4-core Linux container (Intel Xeon 2.30 GHz; Node 22.23.5, Python 3.13.18). "Busy" ran four CPU-bound loops alongside. Medians:

| Program | Idle wall s | Idle CPU s | Busy wall s | Busy CPU s | Peak memory MB |
|---|---:|---:|---:|---:|---:|
| Node, empty | 0.018 | 0.018 | 0.044 | 0.018 | 34 |
| Python, empty | 0.010 | 0.010 | 0.020 | 0.010 | 13 |
| Node, sort 10^6 | 0.283 | 0.285 | 0.389 | 0.290 | 95 |
| Python, sort 10^6 | 0.181 | 0.180 | 0.175 | 0.173 | 54 |

CPU time barely moved under load while wall time rose by up to about 2.4 times (Node, empty), which is why CPU time makes the steadier main limit. The runtime alone takes 13 to 34 MB before any student code runs, so a memory limit has to sit on top of that floor. These are one machine's figures, not typical student laptops: Windows and macOS, slower CPUs and antivirus scanning on start-up are **unmeasured**.

## Per-item method

For each code item:

1. Run the reference solution on the item's tests in the chosen sandbox and record CPU time, wall time and peak memory, several times.
2. CPU limit = reference CPU time × C83, at least the runtime's empty-program CPU time. Wall limit = CPU limit × C84. Memory limit = reference peak memory × C83, at least the runtime floor. C85 caps all three, so a slow reference can't grant unbounded resources.
3. Re-measure on the student's own machine the first time an item runs there, since laptops differ. Each student's data stays theirs ([ADR-0006](../decisions/0006-per-student-data-only.md)).

A reference measured against itself can't show how often the limits cut off a correct but slower solution. That needs independent correct implementations of the same items, which don't exist until code items are generated (#106).

## What would settle it

- Generate a set of code items with reference solutions, write two or three independent correct solutions for each (including plainly slower but acceptable ones), and measure on Windows, macOS and Linux laptops, idle and busy.
- For candidate values of C83 and C84, report how often correct solutions are cut off, separately from how quickly runaway code (infinite loops, unbounded allocation, sleeping) is stopped.

## Reproduce

Save this as `measure.py` outside the checkout and run `python3 -I measure.py 20`. For the busy run, start four `while :; do :; done` loops first.

```python
import os, statistics, subprocess, sys, time, json
def run(cmd):
    t0 = time.perf_counter()
    p = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    _, status, ru = os.wait4(p.pid, 0)
    assert os.waitstatus_to_exitcode(status) == 0, cmd
    return time.perf_counter() - t0, ru.ru_utime + ru.ru_stime, ru.ru_maxrss / 1024
cases = {
    "node empty": ["node", "-e", "0"],
    "python empty": ["python3", "-I", "-c", "0"],
    "node sort 1e6": ["node", "-e", "const a=Array.from({length:1e6},(_, i)=>(i*7919)%1000003);a.sort((x,y)=>x-y)"],
    "python sort 1e6": ["python3", "-I", "-c", "a=[(i*7919)%1000003 for i in range(10**6)];a.sort()"],
}
n = int(sys.argv[1])
for name, cmd in cases.items():
    runs = [run(cmd) for _ in range(n)]
    print(name, [round(statistics.median(v), 3) for v in zip(*runs)])
```
