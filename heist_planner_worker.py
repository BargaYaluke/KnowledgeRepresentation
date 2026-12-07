"""Host the Pyperplan CLI in a single child process and keep its log private.

SWI starts this process with null OS streams. Opening the log here prevents
other children of the game server from inheriting a handle to this job's file
on Windows. Running the module in-process also keeps one killable PID per job.
"""
import contextlib
import runpy
import sys
import traceback


def main() -> None:
    domain, problem, log = sys.argv[1:]
    with open(log, "w", encoding="utf-8") as output:
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            sys.argv = ["pyperplan", "-s", "bfs", domain, problem]
            try:
                runpy.run_module("pyperplan", run_name="__main__", alter_sys=False)
            except Exception:
                # A traceback emitted after leaving the context would go to
                # the null stderr. Preserve both diagnostics and failure.
                traceback.print_exc(file=output)
                raise SystemExit(1)


if __name__ == "__main__":
    main()

