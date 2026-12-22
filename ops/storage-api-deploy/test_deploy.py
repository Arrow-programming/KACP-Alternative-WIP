import io
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

import deploy


class BundleTests(unittest.TestCase):
    @staticmethod
    def archive(files, extra=None):
        with io.BytesIO() as output:
            with tarfile.open(fileobj=output, mode="w:gz") as bundle:
                for name, content in files.items():
                    item = tarfile.TarInfo(name)
                    item.size = len(content)
                    bundle.addfile(item, io.BytesIO(content))
                if extra is not None:
                    bundle.addfile(extra)
            return output.getvalue()

    def setUp(self):
        self.files = {name: (deploy.SOURCE / name).read_bytes() for name in deploy.REQUIRED}

    def test_build_and_verify(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "bundle.tar.gz"
            deploy.build(output)
            self.assertEqual(set(deploy.verify_bundle(output.read_bytes())), set(self.files))

    def test_rejects_unexpected_path(self):
        files = {**self.files, "../../outside": b"bad"}
        with self.assertRaisesRegex(ValueError, "Unexpected API bundle entry"):
            deploy.verify_bundle(self.archive(files))

    def test_rejects_missing_file(self):
        files = dict(self.files)
        del files["v2.py"]
        with self.assertRaisesRegex(ValueError, "missing required files"):
            deploy.verify_bundle(self.archive(files))

    def test_rejects_symlink(self):
        item = tarfile.TarInfo("kinds/evil.json")
        item.type = tarfile.SYMTYPE
        item.linkname = "/etc/shadow"
        with self.assertRaisesRegex(ValueError, "Unexpected API bundle entry"):
            deploy.verify_bundle(self.archive(self.files, item))

    def test_build_rejects_invalid_kind_definition(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory)
            for name, content in self.files.items():
                (source / name).write_bytes(content)
            (source / "kinds").mkdir()
            (source / "kinds" / "bad_kind.json").write_text('{"scope":"project"}')
            with patch.object(deploy, "SOURCE", source):
                with self.assertRaises(ValueError):
                    deploy.build(source / "bundle.tar.gz")


if __name__ == "__main__":
    unittest.main()
