"""Keep an unattended run gentle on the laptop.

Between batches the guard sleeps briefly (lower average load) and, every few seconds,
pauses training while the GPU or CPU is too hot, the charger is unplugged, or free RAM
is nearly gone.  It logs temperatures to reports/safety_log.csv.

Environment overrides: ARSL_GPU_MAX (78), ARSL_CPU_MAX (90), ARSL_THROTTLE seconds/batch (0.05).
"""
from __future__ import annotations

import csv
import datetime as dt
import os
import subprocess
import time
from pathlib import Path

from .common import REPORTS

GPU_MAX = float(os.environ.get("ARSL_GPU_MAX", 78))
CPU_MAX = float(os.environ.get("ARSL_CPU_MAX", 90))
RESUME_MARGIN = 10          # degrees below the limit before work resumes
MIN_RAM_GB = 1.0
THROTTLE = float(os.environ.get("ARSL_THROTTLE", 0.05))
LOG = REPORTS / "safety_log.csv"


def gpu_temp() -> float | None:
    try:
        out = subprocess.run(["nvidia-smi", "--query-gpu=temperature.gpu", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=10).stdout
        return float(out.split()[0])
    except Exception:
        return None


def cpu_temp() -> float | None:
    for z in Path("/sys/class/thermal").glob("thermal_zone*"):
        try:
            if (z / "type").read_text().strip() == "x86_pkg_temp":
                return int((z / "temp").read_text()) / 1000
        except Exception:
            continue
    return None


def on_ac() -> bool:
    """False only if a mains adapter exists and none is online."""
    states = []
    for s in Path("/sys/class/power_supply").glob("*"):
        try:
            if (s / "type").read_text().strip() == "Mains":
                states.append((s / "online").read_text().strip() == "1")
        except Exception:
            continue
    return any(states) if states else True


def ram_available_gb() -> float:
    for line in Path("/proc/meminfo").read_text().splitlines():
        if line.startswith("MemAvailable:"):
            return int(line.split()[1]) / 1e6
    return 99.0


def reasons_to_pause(gpu, cpu, ac, ram, paused: bool) -> list[str]:
    """Why work should stop now.  While paused, temperatures must drop below limit - margin."""
    margin = RESUME_MARGIN if paused else 0
    why = []
    if gpu is not None and gpu >= GPU_MAX - margin:
        why.append(f"GPU {gpu:.0f}C")
    if cpu is not None and cpu >= CPU_MAX - margin:
        why.append(f"CPU {cpu:.0f}C")
    if not ac:
        why.append("on battery")
    if ram < MIN_RAM_GB:
        why.append(f"only {ram:.1f} GB RAM free")
    return why


class Guard:
    def __init__(self, interval: float = 15.0, log_every: float = 60.0):
        self.interval, self.log_every = interval, log_every
        self.last_check = self.last_log = 0.0

    def _log(self, gpu, cpu, ac, ram, paused: str) -> None:
        REPORTS.mkdir(exist_ok=True)
        new = not LOG.exists()
        with LOG.open("a", newline="") as f:
            w = csv.writer(f)
            if new:
                w.writerow(["time", "gpu_c", "cpu_c", "on_ac", "ram_free_gb", "paused_because"])
            w.writerow([dt.datetime.now().isoformat(timespec="seconds"), gpu, cpu, int(ac), round(ram, 1), paused])

    def check(self) -> None:
        now = time.time()
        if now - self.last_check < self.interval:
            return
        self.last_check = now
        paused = False
        while True:
            gpu, cpu, ac, ram = gpu_temp(), cpu_temp(), on_ac(), ram_available_gb()
            why = reasons_to_pause(gpu, cpu, ac, ram, paused)
            if why or now - self.last_log >= self.log_every:
                self._log(gpu, cpu, ac, ram, "; ".join(why))
                self.last_log = time.time()
            if not why:
                return
            if not paused:
                print(f"\n[guard] pausing: {', '.join(why)}", flush=True)
            paused = True
            time.sleep(30)

    def step(self, *_) -> None:
        """Per-batch callback: short breather, then the periodic health check."""
        if THROTTLE > 0:
            time.sleep(THROTTLE)
        self.check()


def attach(model) -> Guard:
    guard = Guard()
    model.add_callback("on_train_batch_end", guard.step)
    model.add_callback("on_val_batch_end", guard.step)
    return guard
