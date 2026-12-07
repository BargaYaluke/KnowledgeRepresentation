"""HTTP-level gameplay, persistence and concurrency tests; no production cookies or saves."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from uuid import uuid4
from concurrent.futures import ThreadPoolExecutor
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPCookieProcessor, Request, build_opener

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "tests" / "fixtures"

# Public, seeded walkthrough. Every API command must be advertised to the UI.
FIXTURE = json.loads((FIXTURES / "expedition-fixture.json").read_text(encoding="utf8"))
STORY = json.loads((FIXTURES / "story-fixture.json").read_text(encoding="utf8"))
OPENING, ENDING = FIXTURE["opening"], FIXTURE["ending"]

def seeded(c, seed=FIXTURE["seed"]):
    return c.api("start", {"revision": c.api()["revision"], "seed": seed})

def first_peek(p):
    return next(a["command"] for a in p["state"]["actions"] if a["command"].startswith("peek:"))



class Client:
    def __init__(self, base):
        self.base = base
        self.opener = build_opener(HTTPCookieProcessor(CookieJar()))
    def http(self, path, data=None):
        body = None if data is None else json.dumps(data).encode()
        req = Request(self.base + path, data=body, headers={"Content-Type": "application/json"})
        try:
            response = self.opener.open(req, timeout=15)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.read()
    def api(self, path="state", data=None, expected=200):
        status, raw = self.http("/api/" + path, data)
        assert status == expected, (status, raw[:400])
        return json.loads(raw)
    def cmd(self, action, current):
        options = [a["command"] for a in current["state"]["actions"]]
        assert action in options, (action, current["revision"], current["state"]["turn"], options, current["journal"][-5:])
        return self.api("action", {"command": action, "revision": current["revision"]})


class Operations(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.home = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.home.cleanup)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            cls.port = sock.getsockname()[1]
        cls.url = "http://127.0.0.1:%d" % cls.port
        cls.start()
        cls.addClassCleanup(cls.stop)
    @classmethod
    def start(cls):
        path = Path(sys.prefix) / ("Library/swipl/bin/swipl.exe" if os.name == "nt" else "bin/swipl")
        cls.server = subprocess.Popen([str(path), "-q", "-s", str(ROOT / "src" / "web_server.pl"), "-g",
            f"serve({cls.port})", "-t", "halt"], cwd=ROOT, stdin=subprocess.DEVNULL,
            env={**os.environ, "CONDA_PREFIX": sys.prefix, "ABYSS_SAVE_DIR": cls.home.name})
        for _ in range(80):
            if cls.server.poll() is not None:
                raise RuntimeError("Test server exited")
            try:
                if Client(cls.url).http("/")[0] == 200: return
            except URLError:
                pass
            time.sleep(.08)
        raise TimeoutError("Test server did not start")
    @classmethod
    def stop(cls):
        if cls.server.poll() is None:
            cls.server.terminate()
        cls.server.wait(10)
    def setUp(self):
        self.c = Client(self.url)
        self.p = self.c.api()
    def test_open_and_seeded_restart(self):
        self.assertIn(b"heist-ui.js", self.c.http("/")[1])
        self.assertEqual(self.p["state"]["phase"], "briefing")
        fresh = self.c.api("start", {"revision": 0, "seed": 819})
        self.assertEqual(fresh["state"]["seed"], 819)
        self.assertEqual(fresh["state"]["campaign"]["format"], "open")

    def test_retired_map_is_read_only_until_explicit_new_game(self):
        # Historical station boards stored only a fixed set of room names.
        # Use a separate cookie and the isolated save directory of this test.
        uid = str(uuid4())
        file = Path(self.home.name, uid + ".run")
        original = (b"abyss_checkpoint(2,8,campaign{seed:42,board:world{seed:42}},[]).\n")
        file.write_bytes(original)
        client = Client(self.url)
        client.opener.addheaders = [("Cookie", "abyss_ops_v2=" + uid)]
        p = client.api()
        self.assertEqual(p["revision"], 8)
        self.assertTrue(p["state"]["restartRequired"])
        self.assertEqual(p["state"]["actions"], [])
        self.assertEqual(p["state"]["rooms"], [])
        client.api("action", {"revision": 8, "command": "deploy_intel"}, expected=422)
        client.api("start", {"revision": 7, "seed": 22, "mode": "story"}, expected=409)
        self.assertEqual(file.read_bytes(), original)
        self.assertEqual(client.api()["revision"], 8)
        p = client.api("start", {"revision": 8, "seed": 22, "mode": "story"})
        self.assertEqual(p["revision"], 9)
        self.assertFalse(p["state"].get("restartRequired", False))
        self.assertEqual(p["state"]["campaign"]["format"], "story")
        self.assertNotEqual(file.read_bytes(), original)
        self.assertEqual(client.cmd("deploy_intel", p)["state"]["ruleset"], "expedition")

    def test_story_is_default_for_new_profiles_and_four_acts_survive_reload(self):
        self.assertEqual(self.p["state"]["campaign"]["storyBeat"], "prologue")
        request = {"revision": self.p["revision"], "seed": STORY["seed"], "mode": "story"}
        p = self.c.api("start", request)
        self.assertEqual(p["state"]["campaign"]["format"], "story")
        events = []
        def observed(s):
            beat = s["campaign"]["storyBeat"]
            if not events or events[-1] != beat:
                events.append(beat)
            return beat
        observed(p["state"])
        for cmd in STORY["opening"] + STORY["ending"]:
            p = self.c.cmd(cmd, p)
            state = p["state"]
            phase = observed(state)
            if cmd == "take:intel":
                self.assertEqual(phase, "return_intel")
                self.stop()
                self.start()
                self.assertEqual(self.c.api()["state"], state)
            if phase == "debrief":
                sites = [a["command"] for a in state["actions"] if a["group"] == "mission"]
                self.assertEqual(sites, ["deploy_finale"])
            if phase == "escape":
                self.assertEqual((state["alarm"],state["level"],state["coreStatus"]), (14,3,"confirmed"))
        self.assertEqual(events, ["prologue","retrieve","return_intel","debrief","upload","escape","won"])
        self.assertEqual(p["state"]["outcome"], "won")

    def test_story_cannot_jump_ahead_on_an_empty_retreat(self):
        p = self.c.api("start", {"revision": 0, "seed": STORY["seed"], "mode": "story"})
        for cmd in STORY["retreat"]:
            p = self.c.cmd(cmd, p)
        self.assertEqual(p["state"]["campaign"]["storyBeat"], "retry_intel")
        for cmd in ["deploy_finale", "advance_window", "deploy_supply"]:
            rejected = self.c.api("action", {"revision": p["revision"],"command": cmd}, expected=422)
            self.assertEqual((rejected["revision"], rejected["state"]), (p["revision"],p["state"]))
    def test_room_art_is_served_as_webp(self):
        names = ["dock-slipway"] + ["hull-" + v for v in
            "relay control hub gallery supply pump berth ballast cable mess hatchway sonar locker walkway".split()]
        for name in names:
            with self.subTest(name=name), self.c.opener.open(self.url + "/assets/" + name + ".webp") as response:
                self.assertEqual(response.headers.get_content_type(), "image/webp")
                header = response.read(12)
                self.assertEqual((header[:4], header[8:]), (b"RIFF", b"WEBP"))

    def test_rejected_actions_do_not_consume_progress(self):
        for cmd in ["move:north", "oops", "deploy_finale"]:
            p = self.c.api("action", {"revision":0,"command":cmd}, 422)
            self.assertEqual(p["revision"], 0)
        self.assertEqual(self.c.api("action", {"command":"deploy_intel"}, 400), {"error":"缺少有效的进度版本。"})
    def test_agent_ap_peeking_and_round(self):
        p = self.c.cmd("deploy_intel", self.p)
        self.assertEqual(len([a for a in p["state"]["agents"] if a["ap"] == 3]), 2)
        p = self.c.cmd(first_peek(p), p)
        p = self.c.cmd("switch:qiao", p)
        s = p["state"]
        self.assertEqual((s["turn"],s["active"],[a["ap"] for a in s["agents"]]), (1,"qiao",[2,3]))
        p = self.c.cmd("end_turn", p)
        self.assertEqual((p["state"]["turn"],p["state"]["alarm"]), (2,1))
    def test_profiles_and_racing_tabs(self):
        other = Client(self.url)
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda _: self.c.http("/api/action",{"command":"deploy_intel","revision":0})[0], range(2)))
        self.assertEqual(sorted(results), [200,409])
        self.assertEqual(other.api()["state"]["phase"], "briefing")
    def test_disk_checkpoint_after_server_restart(self):
        before = self.c.cmd("deploy_intel", self.p)
        before = self.c.cmd(first_peek(before), before)
        self.stop()
        self.start()
        after = self.c.api()
        self.assertEqual((after["revision"], after["state"], after["journal"]),
                         (before["revision"], before["state"], before["journal"]))
        self.assertEqual(self.c.cmd("end_turn",after)["state"]["turn"], 2)
    def test_abort_to_headquarters(self):
        p = seeded(self.c)
        for cmd in FIXTURE["retreat"]:
            p = self.c.cmd(cmd,p)
        self.assertEqual((p["state"]["phase"],p["state"]["campaign"]["credits"]),("briefing",0))
        report = p["state"]["campaign"]["history"][0]
        self.assertEqual(report["result"], "retreated")
        self.assertEqual([(g["id"],g["status"]) for g in report["goals"]], [("operation","failed")])

    def test_discovery_reveals_optional_reward_without_disclosing_next_stage(self):
        p = self.c.cmd("deploy_intel", seeded(self.c, 8))
        self.assertEqual([(g["id"],g["kind"]) for g in p["state"]["goals"]],
                         [("operation","required")])
        p = self.c.cmd("peek:supply", p)
        chip = next(g for g in p["state"]["goals"] if g["kind"] == "optional")
        self.assertEqual((chip["id"],chip["rewardCredits"],chip["done"],chip["status"]),
                         ("chip",3,False,"active"))
        self.assertNotIn("bell", [g["id"] for g in p["state"]["goals"]])
        self.assertFalse(next(r for r in p["state"]["rooms"] if r["id"] == "supply")["visited"])

    def test_complete_campaign_using_advertised_commands(self):
        p = seeded(self.c)
        for cmd in OPENING + ENDING:
            self.assertIn(cmd, [a["command"] for a in p["state"]["actions"]])
            p = self.c.cmd(cmd,p)
        state = p["state"]
        self.assertEqual((state["phase"], state["outcome"], state["actions"]), ("over", "won", []))
        self.assertEqual([x["result"] for x in state["campaign"]["history"]], ["won", "won"])
        for sortie in state["campaign"]["history"]:
            required = [(g["id"],g["status"]) for g in sortie["goals"] if g["kind"] == "required"]
            self.assertEqual(dict(required), dict.fromkeys(["terminal","operation","bell","extract"], "done"))

    def test_blind_contact_and_scouted_contact(self):
        p = seeded(self.c, 0)
        for cmd in ["deploy_intel","move:control","move:gallery"]:
            p = self.c.cmd(cmd,p)
        known = self.c.cmd("peek:walkway",p)
        self.assertTrue(any(e["id"] == "guard" and e["room"] == "walkway" for e in known["state"]["enemies"]))
        self.assertTrue(all(a["status"] == "active" for a in known["state"]["agents"]))
        p = seeded(self.c, 0)
        for cmd in ["deploy_intel","move:control","move:gallery","move:walkway"]:
            p = self.c.cmd(cmd,p)
        people = {a["id"]:a for a in p["state"]["agents"]}
        self.assertEqual(people["lin"]["status"], "dead")
        self.assertEqual((people["qiao"]["apMax"],people["qiao"]["sightRounds"]),(1,3))
        self.assertNotIn("tracked", people["qiao"])
        self.assertEqual({c["id"] for c in p["state"]["radarContacts"]}, {"guard", "drone"})
        for contact in p["state"]["radarContacts"]:
            self.assertLessEqual(set(contact), {"id", "x", "y", "room"})
        self.assertNotIn("rewind_round",[a["command"] for a in p["state"]["actions"]])
        self.assertEqual(self.c.api()["state"],p["state"])
        for remaining in (2, 1, 0):
            p = self.c.cmd("end_turn",p)
            qiao = next(a for a in p["state"]["agents"] if a["id"] == "qiao")
            self.assertEqual((qiao["sightRounds"], qiao["apMax"]), (remaining, 1))
            self.assertEqual(bool(p["state"]["radarContacts"]), remaining > 0)

    def test_rewind_survives_restart_and_cannot_be_used_twice(self):
        p = self.c.cmd("deploy_intel",self.p)
        entry = p["state"]
        for cmd in [first_peek(p),"end_turn","switch:qiao"]:
            p = self.c.cmd(cmd,p)
        self.stop()
        self.start()
        p = self.c.cmd("rewind_round",self.c.api())
        self.assertEqual(p["state"],entry)
        p = self.c.cmd("end_turn",p)
        self.assertNotIn("rewind_round",[x["command"] for x in p["state"]["actions"]])


if __name__ == "__main__":
    unittest.main()
