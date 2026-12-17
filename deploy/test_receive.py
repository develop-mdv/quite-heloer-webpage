import hashlib
import io
from pathlib import Path
import tempfile
import tarfile
import unittest

from importlib.machinery import SourceFileLoader
from importlib.util import module_from_spec, spec_from_loader

loader = SourceFileLoader("receiver", str(Path(__file__).with_name("receive-release.py")))
receiver = module_from_spec(spec_from_loader(loader.name, loader))
loader.exec_module(receiver)


def build(rev, extra=None):
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w:gz") as tar:
        for name, body in {"index.html": "site", "sitemap.xml": "sitemap",
                           "download/index.html": "download", "native-demo/index.html": "demo",
                           "qh-release.txt": rev, **(extra or {})}.items():
            data = body.encode()
            item = tarfile.TarInfo(name)
            item.size = len(data)
            tar.addfile(item, io.BytesIO(data))
    return out.getvalue()


class ReceiverTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "releases").mkdir()
        self.db = self.root / "mock.db"
        self.db.write_text("unchanged")
        self.current = self.root / "current"

    def deploy(self, rev, confirm=lambda _: True, extra=None):
        data = build(rev, extra)
        receiver.receive(self.root, confirm, rev + " " + hashlib.sha256(data).hexdigest(),
                         io.BytesIO(data))

    def test_release_and_rollback(self):
        self.deploy("a" * 40)
        prev = self.current.resolve()
        self.assertEqual((self.current / "qh-release.txt").read_text(), "a" * 40)
        with self.assertRaises(RuntimeError):
            self.deploy("b" * 40, lambda _: False)
        self.assertEqual(self.current.resolve(), prev)
        self.assertEqual(list((self.root / "releases").iterdir()), [prev])
        self.assertEqual(self.db.read_text(), "unchanged")

    def test_malformed_and_traversal(self):
        with self.assertRaises(ValueError):
            receiver.receive(self.root, lambda _: True, "echo nope", io.BytesIO())
        with self.assertRaises(ValueError):
            self.deploy("c" * 40, extra={"../mock.db": "overwrite"})
        self.assertFalse(self.current.exists())
        self.assertEqual(self.db.read_text(), "unchanged")

    def test_bad_checksum(self):
        with self.assertRaisesRegex(ValueError, "checksum"):
            receiver.receive(self.root, lambda _: True, "a" * 40 + " " + "b" * 64, io.BytesIO(b"bad"))

    def test_first_boot_failure(self):
        with self.assertRaises(RuntimeError):
            self.deploy("b" * 40, lambda _: False)
        self.assertFalse(self.current.is_symlink())


if __name__ == "__main__":
    unittest.main()
