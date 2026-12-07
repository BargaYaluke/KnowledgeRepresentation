"""HTTP integration tests. Run inside the abyss-archive Conda environment."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPCookieProcessor, Request, build_opener

PROJECT = Path(__file__).resolve().parent


class Browser:
    def __init__(self, url):
        self.url = url
        self.opener = build_opener(HTTPCookieProcessor(CookieJar()))

    def fetch(self, route, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = Request(self.url + route, data=data, headers={"Content-Type": "application/json"})
        try:
            response = self.opener.open(req, timeout=25)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.read()

    def api(self, route, body=None, expected=200):
        status, data = self.fetch("/api/" + route, body)
        if status != expected:
            raise AssertionError(f"{route} returned {status}: {data[:400]!r}")
        return json.loads(data)


class WebDiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        cls.url = f"http://127.0.0.1:{port}"
        executable = Path(sys.prefix) / ("Library/swipl/bin/swipl.exe" if os.name == "nt" else "bin/swipl")
        cls.stderr = tempfile.TemporaryFile()
        cls.addClassCleanup(cls.stderr.close)
        cls.server = subprocess.Popen(
            [str(executable), "-q", "-s", "web_server.pl", "-g", f"web_server:serve({port})", "-t", "halt"],
            cwd=PROJECT, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=cls.stderr,
        )
        cls.addClassCleanup(cls.stop_server)
        probe = Browser(cls.url)
        for _ in range(100):
            if cls.server.poll() is not None:
                cls.stderr.seek(0)
                raise RuntimeError(cls.stderr.read().decode(errors="replace"))
            try:
                if probe.fetch("/")[0] == 200:
                    return
            except URLError:
                pass
            time.sleep(0.1)
        raise RuntimeError("Local game server did not become ready")

    @classmethod
    def stop_server(cls):
        if cls.server.poll() is None:
            cls.server.terminate()
        cls.server.wait(timeout=10)

    def setUp(self):
        self.browser = Browser(self.url)
        self.current = self.browser.api("state")

    def act(self, command):
        controls = {a["command"] for a in self.current["state"]["actions"]}
        self.assertIn(command, controls)
        self.current = self.browser.api("action", {"command": command, "revision": self.current["revision"]})
        return self.current["state"]

    def test_controls_recover_cargo_and_finish_the_dive(self):
        self.assertEqual(self.current["state"]["signals"], [])
        for cmd in ["take(jammer)", "e", "s", "equalize(pump)", "e", "n", "s"]:
            self.act(cmd)
        self.assertIn("8", self.current["state"]["forecast"])
        self.assertIn("Archive manifest copied", self.current["state"]["signals"])
        released = self.act("intercept_cargo")
        self.assertIn({"id": "black_box", "qty": 1}, released["floor"])
        self.assertIn("Cargo override spent", released["signals"])
        self.assertTrue(any("clamp" in step for step in self.current["state"]["plan"]))
        for cmd in ["take(black_box)", "s", "w", "escape"]:
            final = self.act(cmd)
        self.assertEqual((final["outcome"], final["turn"], final["oxygen"]), ("won", 11, 1))
        self.assertIn("rescue bell", final["report"].lower())
        self.assertEqual(self.browser.api("state")["state"]["report"], final["report"])

    def test_wait_at_transfer_meets_loaded_hauler_and_wins(self):
        for cmd in ["take(jammer)", "e", "equalize(tank)", "e", "s", "take(oxygen_tank)"]:
            self.act(cmd)
        waiting = self.current["state"]
        self.assertTrue(waiting["haulerLoaded"])
        self.assertEqual(waiting["nextTeamAction"], {"kind": "move", "robot": "hauler", "to": "transfer"})
        arrived = self.act("wait")
        self.assertEqual(arrived["turn"], waiting["turn"] + 1)
        self.assertEqual(arrived["oxygen"], waiting["oxygen"] - waiting["baseCost"])
        self.assertEqual(arrived["nextTeamAction"]["kind"], "deposit-box")
        tray = self.act("intercept_cargo")
        self.assertFalse(tray["haulerLoaded"])
        self.assertIn({"id": "black_box", "qty": 1}, tray["floor"])
        for cmd in ["take(black_box)", "s", "w", "escape"]:
            final = self.act(cmd)
        self.assertEqual((final["outcome"], final["oxygen"], final["nextTeamAction"]), ("won", 1, None))

    def test_sessions_refresh_and_new_dive(self):
        other = Browser(self.url)
        other_start = other.api("state")
        self.act("e")
        self.assertEqual(self.browser.api("state")["state"]["room"], "hub")
        self.assertEqual(other.api("state")["revision"], other_start["revision"])
        self.assertEqual(other.api("state")["state"]["room"], "dock")
        restarted = self.browser.api("start", {"seed": 18, "revision": self.current["revision"]})
        self.assertEqual((restarted["state"]["room"], restarted["state"]["seed"]), ("dock", 18))

    def test_medical_pod_and_chinese_briefings(self):
        initial = self.current["state"]
        self.assertEqual(len(initial["zh"]["rooms"]), 11)
        for edge in initial["links"]:
            self.assertIn(edge["direction"], ("n", "s", "e", "w"))
        for cmd in ["n", "e", "equalize(manifold)", "e", "s", "take(black_box)", "n",
                    "use(oxygen_tank)", "w", "w", "divert(medical)", "e", "e", "escape"]:
            self.assertIn(cmd, self.current["state"]["zh"]["actions"])
            final = self.act(cmd)
        self.assertEqual((final["outcome"], final["turn"], final["oxygen"]), ("won", 13, 5))
        self.assertIn("撤离地点：医务舱", final["zh"]["report"])

    def test_freight_repair_is_visible_in_chinese_comms(self):
        self.act("n")
        self.assertNotIn("divert(medical)", self.current["state"]["zh"]["actions"])
        state = self.act("divert(freight)")
        self.assertTrue(any("恢复货运" in step for step in state["zh"]["plan"]))
        lines = []
        while self.current["state"]["turn"] < 9:
            self.act("wait")
            lines.extend(self.current["logZh"])
        self.assertIn("工程机在继电室恢复货运供电", lines)

    def test_concurrent_clicks_advance_only_one_turn(self):
        payload = {"command": "e", "revision": self.current["revision"]}
        with ThreadPoolExecutor(max_workers=2) as pool:
            replies = list(pool.map(lambda _: self.browser.fetch("/api/action", payload), range(2)))
        self.assertEqual(sorted(status for status, _ in replies), [200, 409])
        self.assertEqual(self.browser.api("state")["state"]["turn"], 1)

    def test_unknown_button_has_no_effect(self):
        response, _ = self.browser.fetch("/api/action", {"command": "unknown", "revision": self.current["revision"]})
        self.assertTrue(400 <= response < 500)
        self.assertEqual(self.browser.api("state")["revision"], self.current["revision"])


if __name__ == "__main__":
    unittest.main()
