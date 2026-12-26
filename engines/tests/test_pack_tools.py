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

    def test_dependency_forms(self):
        """conda-forge düzeyi birkaç biçimde yazar; okunamayan koşul geçmiş sayılmaz."""
        for dep, n in (("_x86_64-microarch-level >=3", 3), ("_x86_64-microarch-level 4.*", 4), ("x86_64-microarch-level 4.* 2_x86_64_v4", 4),
                       ("_x86_64-microarch-level >=1,<3", 1), ("_x86_64-microarch-level >2", 3), ("_x86_64-microarch-level", 99),
                       ("_x86_64-microarch-level bilinmeyen", 99), ("numpy >=2", None), ("_x86_64-microarch-level-ek 4", None)):
            self.assertEqual(check_cpu_level.required(dep), n, dep)
        self.assertEqual(self.run_check(["_x86_64-microarch-level 4.*"], "x86_64_v3"), 1)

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

    def test_manifest_renewed_platform(self):
        """--yenile: yalnız o platformun sürümü artar; sonraki düz değişiklik bu sürümü düşürmez."""
        a = {"file": "e", "url": "u", "sha256": "s", "size": 1, "unpacked": 2}
        man = {"packVersion": 1, "minPack": 1, "driver": 1, "assets": {"mac-x64": dict(a), "win-x64": dict(a)}}
        meta = {"plat": "win-x64", "file": "f-r2", "sha256": "yeni", "size": 5, "unpacked": 9}
        out = manifest_asset.replace(man, meta, "a/b", renew=True)
        self.assertEqual((out["packVersion"], out["minPack"], out["assets"]["win-x64"]["packVersion"]), (1, 1, 2))
        self.assertNotIn("packVersion", out["assets"]["mac-x64"])
        self.assertIn("/motor-1/", out["assets"]["win-x64"]["url"], "dosya aynı ön sürümde durur")
        out = manifest_asset.replace(out, {**meta, "file": "f-r3"}, "a/b")
        self.assertEqual(out["assets"]["win-x64"]["packVersion"], 2)
        self.assertEqual(manifest_asset.replace(out, meta, "a/b", renew=True)["assets"]["win-x64"]["packVersion"], 3)

    def test_next_pack_is_newer_everywhere(self):
        """Ortak sürüm artırılınca, sürümü tek başına yükselmiş platformlar da yeni paketi görmeli."""
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(root, "PACK_VERSION"), encoding="utf-8") as f:
            pack = int(f.read())
        with open(os.path.join(root, "manifest.json"), encoding="utf-8") as f:
            man = json.load(f)
        if pack != man["packVersion"]:
            self.assertGreater(pack, max(manifest_asset.version(man, p) for p in man["assets"]))


if __name__ == "__main__":
    unittest.main()
