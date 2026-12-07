"""Long-lived local server check using independent cookie jars and temporary saves."""
from concurrent.futures import ThreadPoolExecutor

from test_web import Client, Operations, OPENING, ENDING, seeded


def campaign(base):
    c = Client(base)
    p = seeded(c)
    requests = 2
    for cmd in OPENING + ENDING:
        p = c.cmd(cmd, p)
        q = c.api()
        assert (p["revision"], p["state"]) == (q["revision"], q["state"])
        requests += 2
    assert p["state"]["outcome"] == "won"
    return requests


if __name__ == "__main__":
    Operations.setUpClass()
    try:
        with ThreadPoolExecutor(max_workers=4) as pool:
            count = sum(pool.map(campaign, [Operations.url] * 8))
        print(f"{count} HTTP requests passed, eight campaigns won on one server.")
    finally:
        Operations.doClassCleanups()
