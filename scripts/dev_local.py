#!/usr/bin/env python3
"""
Cross-platform local dev launcher for RAGFlow.

Usage:
  python scripts/dev_local.py up
  python scripts/dev_local.py down
  python scripts/dev_local.py status
"""

from __future__ import annotations

import argparse
import json
import os
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parent.parent
LOG_DIR = ROOT / "logs"
STATE_FILE = LOG_DIR / "dev-local-state.json"
COMPOSE_FILE = ROOT / "docker" / "docker-compose-base.yml"
NPM_BIN = "npm.cmd" if os.name == "nt" else "npm"


def log(message: str) -> None:
    print(f"[dev-local] {message}", flush=True)


def run(
    cmd: list[str],
    cwd: Path | None = None,
    *,
    check: bool = True,
    capture: bool = False,
    env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    if cwd is None:
        cwd = ROOT
    log("$ " + " ".join(cmd))
    result = subprocess.run(
        cmd,
        cwd=str(cwd),
        text=True,
        capture_output=capture,
        encoding="utf-8",
        errors="replace",
        env=env,
    )
    if check and result.returncode != 0:
        stdout = result.stdout.strip() if result.stdout else ""
        stderr = result.stderr.strip() if result.stderr else ""
        details = "\n".join(part for part in [stdout, stderr] if part)
        raise RuntimeError(f"Command failed ({result.returncode}): {' '.join(cmd)}\n{details}")
    return result


def spawn(
    cmd: list[str],
    cwd: Path,
    stdout_path: Path,
    stderr_path: Path,
    env: dict[str, str] | None = None,
) -> subprocess.Popen[str]:
    stdout_path.parent.mkdir(parents=True, exist_ok=True)
    stdout_file = stdout_path.open("w", encoding="utf-8")
    stderr_file = stderr_path.open("w", encoding="utf-8")

    kwargs: dict[str, Any] = {
        "cwd": str(cwd),
        "stdout": stdout_file,
        "stderr": stderr_file,
        "text": True,
        "env": env,
    }
    if os.name == "nt":
        kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP  # type: ignore[attr-defined]
    else:
        kwargs["start_new_session"] = True

    proc = subprocess.Popen(cmd, **kwargs)
    stdout_file.close()
    stderr_file.close()
    return proc


def is_alive(pid: int | None) -> bool:
    if not pid or pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def terminate_pid(pid: int, timeout_sec: int = 5) -> None:
    if not is_alive(pid):
        return

    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/PID", str(pid), "/T"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        deadline = time.time() + timeout_sec
        while time.time() < deadline:
            if not is_alive(pid):
                return
            time.sleep(0.2)
        subprocess.run(
            ["taskkill", "/PID", str(pid), "/T", "/F"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        return

    try:
        os.killpg(pid, signal.SIGTERM)
    except ProcessLookupError:
        return
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        if not is_alive(pid):
            return
        time.sleep(0.2)
    try:
        os.killpg(pid, signal.SIGKILL)
    except ProcessLookupError:
        return


def read_state() -> dict[str, Any]:
    if not STATE_FILE.exists():
        return {}
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}


def write_state(state: dict[str, Any]) -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")


def remove_state() -> None:
    if STATE_FILE.exists():
        STATE_FILE.unlink()


def get_compose_services() -> list[dict[str, Any]]:
    result = run(
        ["docker", "compose", "-f", str(COMPOSE_FILE), "ps", "--format", "json"],
        capture=True,
    )
    services: list[dict[str, Any]] = []
    for line in result.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            services.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return services


def wait_compose_healthy(timeout_sec: int) -> None:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        services = get_compose_services()
        if services:
            unhealthy = [
                s
                for s in services
                if s.get("State") != "running"
                or (s.get("Health") and s.get("Health") != "healthy")
            ]
            if not unhealthy:
                return
            detail = ", ".join(f"{s.get('Service')}:{s.get('Health')}" for s in unhealthy)
            log(f"Waiting for healthy dependencies: {detail}")
        else:
            log("Waiting for Docker dependencies...")
        time.sleep(5)
    raise TimeoutError("Timed out waiting for docker dependencies to become healthy.")


def wait_http(url: str, expected_text: str, timeout_sec: int) -> None:
    deadline = time.time() + timeout_sec
    expected = expected_text.lower()
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3) as resp:
                body = resp.read(8192).decode("utf-8", errors="ignore").lower()
                if resp.status == 200 and expected in body:
                    return
        except (urllib.error.URLError, TimeoutError, OSError):
            pass
        time.sleep(2)
    raise TimeoutError(f"Timed out waiting for {url}.")


def endpoint_is_ready(url: str, expected_text: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=2) as resp:
            body = resp.read(4096).decode("utf-8", errors="ignore").lower()
            return resp.status == 200 and expected_text.lower() in body
    except (urllib.error.URLError, TimeoutError, OSError):
        return False


def is_tcp_port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(1)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def find_python_exe() -> Path | None:
    candidates = [
        ROOT / ".venv" / "Scripts" / "python.exe",
        ROOT / ".venv" / "bin" / "python",
    ]
    for c in candidates:
        if c.exists():
            return c
    return None


def stop_managed_processes() -> None:
    state = read_state()
    if not state:
        return
    pids = []
    backend_pid = state.get("backend_pid")
    if isinstance(backend_pid, int):
        pids.append(backend_pid)
    frontend_pid = state.get("frontend_pid")
    if isinstance(frontend_pid, int):
        pids.append(frontend_pid)
    for pid in state.get("executor_pids", []):
        if isinstance(pid, int):
            pids.append(pid)

    for pid in pids:
        log(f"Stopping PID={pid}")
        terminate_pid(pid)

    remove_state()


def cmd_up(args: argparse.Namespace) -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)

    try:
        run(["docker", "info"], capture=True)
    except RuntimeError as exc:
        raise RuntimeError("Docker engine is not ready. Start Docker Desktop/daemon first.") from exc

    stop_managed_processes()

    run(["docker", "compose", "-f", str(COMPOSE_FILE), "up", "-d"])
    wait_compose_healthy(args.timeout)

    python_exe = find_python_exe()
    if args.bootstrap or python_exe is None:
        run(["uv", "sync", "--python", "3.12", "--all-extras"])
        run(["uv", "run", "download_deps.py"])
        python_exe = find_python_exe()
    if python_exe is None:
        raise RuntimeError("Python venv was not found. Run with --bootstrap.")

    run([str(python_exe), "-c", "import tiktoken; tiktoken.get_encoding('cl100k_base'); print('tiktoken-ok')"])

    env = os.environ.copy()
    env["PYTHONPATH"] = str(ROOT)
    env["NLTK_DATA"] = str(ROOT / "nltk_data")

    frontend_port = args.frontend_port

    state: dict[str, Any] = {
        "started_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "frontend_port": frontend_port,
        "backend_pid": None,
        "executor_pids": [],
        "frontend_pid": None,
    }

    backend_ping = "http://127.0.0.1:9380/v1/system/ping"
    if endpoint_is_ready(backend_ping, "pong"):
        log("Backend already running on :9380, skip starting backend.")
    else:
        backend_proc = spawn(
            [str(python_exe), "-u", "api/ragflow_server.py"],
            cwd=ROOT,
            stdout_path=LOG_DIR / "ragflow_server.out.log",
            stderr_path=LOG_DIR / "ragflow_server.err.log",
            env=env,
        )
        state["backend_pid"] = backend_proc.pid
        wait_http(backend_ping, "pong", args.timeout)

    if state["backend_pid"] is not None:
        for i in range(max(1, args.workers)):
            proc = spawn(
                [str(python_exe), "-u", "rag/svr/task_executor.py", str(i)],
                cwd=ROOT,
                stdout_path=LOG_DIR / f"task_executor_{i}.out.log",
                stderr_path=LOG_DIR / f"task_executor_{i}.err.log",
                env=env,
            )
            state["executor_pids"].append(proc.pid)
    else:
        log("Executors are not started automatically because backend was not launched by this script.")

    web_dir = ROOT / "web"
    if args.bootstrap and not (web_dir / "node_modules").exists():
        run([NPM_BIN, "install"], cwd=web_dir)

    frontend_url = f"http://127.0.0.1:{frontend_port}/"
    if endpoint_is_ready(frontend_url, "<!doctype html>"):
        log(f"Frontend already running on :{frontend_port}, skip starting frontend.")
    else:
        while is_tcp_port_open(frontend_port):
            frontend_port += 1
            frontend_url = f"http://127.0.0.1:{frontend_port}/"
            log(f"Frontend port is occupied. Switching to {frontend_port}.")

        state["frontend_port"] = frontend_port
        frontend_proc = spawn(
            [NPM_BIN, "run", "dev", "--", "--host", "--port", str(frontend_port), "--strictPort"],
            cwd=web_dir,
            stdout_path=LOG_DIR / "web_dev.out.log",
            stderr_path=LOG_DIR / "web_dev.err.log",
            env=env,
        )
        state["frontend_pid"] = frontend_proc.pid
        wait_http(frontend_url, "<!doctype html>", args.timeout)

    write_state(state)
    log("Local RAGFlow is running.")
    log(f"Frontend: {frontend_url}")
    log("Backend : http://127.0.0.1:9380")
    log(f"MySQL   : 127.0.0.1:{args.mysql_port}")
    log(f"State   : {STATE_FILE}")


def cmd_down(args: argparse.Namespace) -> None:
    stop_managed_processes()
    if not args.keep_deps:
        run(["docker", "compose", "-f", str(COMPOSE_FILE), "down"])
    log("Local RAGFlow has been stopped.")


def cmd_status(_: argparse.Namespace) -> None:
    state = read_state()
    print(json.dumps(state, indent=2, ensure_ascii=False))

    frontend_port = 8000
    if isinstance(state.get("frontend_port"), int):
        frontend_port = int(state["frontend_port"])

    for url, expected in [
        ("http://127.0.0.1:9380/v1/system/ping", "pong"),
        (f"http://127.0.0.1:{frontend_port}/", "<!doctype html>"),
    ]:
        ready = endpoint_is_ready(url, expected)
        log(f"{url} -> {'up' if ready else 'down'}")

    try:
        run(["docker", "compose", "-f", str(COMPOSE_FILE), "ps"], check=False)
    except RuntimeError:
        pass


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Cross-platform local launcher for RAGFlow")
    sub = parser.add_subparsers(dest="command", required=True)

    up = sub.add_parser("up", help="Start local dev stack")
    up.add_argument("--workers", type=int, default=1, help="Task executor workers")
    up.add_argument("--frontend-port", type=int, default=8000, help="Frontend dev server port")
    up.add_argument("--timeout", type=int, default=300, help="Startup timeout (seconds)")
    up.add_argument("--bootstrap", action="store_true", help="Install deps if missing")
    up.add_argument("--mysql-port", type=int, default=5455, help="Displayed in startup summary only")
    up.set_defaults(func=cmd_up)

    down = sub.add_parser("down", help="Stop local dev stack")
    down.add_argument("--keep-deps", action="store_true", help="Keep docker dependencies running")
    down.set_defaults(func=cmd_down)

    status = sub.add_parser("status", help="Show local dev state")
    status.set_defaults(func=cmd_status)
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    try:
        args.func(args)
        return 0
    except Exception as exc:  # noqa: BLE001
        log(f"ERROR: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
