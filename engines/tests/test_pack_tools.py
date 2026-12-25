"""Paket araçları: işlemci düzeyi denetimi ve manifestte tek platformun değişmesi."""
import contextlib
import copy
import io
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))
import check_cpu_level  # noqa: E402
import manifest_asset  # noqa: E402


class PackTools(unittest.TestCase):
    def run_check(self, depends, cpu):
        with tempfile.TemporaryDirectory() as env:
            os.mkdir(os.path.join(env, "conda-meta"))
            with open(os.path.join(env, "conda-meta", "a-1-0.json"), "w", encoding="utf-8") as f:
                json.dump({"name": "a", "fn": "a-1-0.conda", "depends": depends}, f)
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                return check_cpu_level.main(["x", env, cpu])

    def test_cpu_level(self):
        v4 = ["python", "_x86_64-microarch-level >=4"]
        self.assertEqual(self.run_check(v4, "x86_64_v3"), 1)
        self.assertEqual(self.run_check(v4, "x86_64_v4"), 0)
        self.assertEqual(self.run_check(["_x86_64-microarch-level >=3"], "x86_64_v3"), 0)
        self.assertEqual(self.run_check(["_x86_64-microarch-level >=3"], "x86_64"), 1)
        self.assertEqual(self.run_check(["python"], "x86_64"), 0)
        self.assertEqual(self.run_check(v4, ""), 0, "sınır verilmeyen platform")
        with self.assertRaises(SystemExit):
            self.run_check(v4, "haswell")

    def test_missing_env_is_an_error(self):
        with tempfile.TemporaryDirectory() as env, self.assertRaises(SystemExit):
            check_cpu_level.main(["x", env, "x86_64"])

    def test_manifest_single_platform(self):
        a = {"file": "e", "url": "u", "sha256": "s", "size": 1, "unpacked": 2}
        man = {"packVersion": 1, "minPack": 1, "driver": 1, "assets": {"linux-x64": dict(a), "win-x64": dict(a)}}
        before = copy.deepcopy(man)
        meta = {"plat": "linux-x64", "file": "molview-motor-1-linux-x64-r2.tar.gz", "sha256": "yeni", "size": 5, "unpacked": 9}
        out = manifest_asset.replace(man, meta, "a/b")
        self.assertEqual(out["assets"]["win-x64"], before["assets"]["win-x64"])
        self.assertEqual((out["packVersion"], out["minPack"]), (1, 1))
        self.assertEqual(out["assets"]["linux-x64"]["url"], "https://github.com/a/b/releases/download/motor-1/molview-motor-1-linux-x64-r2.tar.gz")
        with self.assertRaises(SystemExit):
            manifest_asset.replace(man, {**meta, "plat": "yok"}, "a/b")


if __name__ == "__main__":
    unittest.main()
