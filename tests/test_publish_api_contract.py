"""The contract publisher must upload only public contract files."""

import os
from pathlib import Path
import sys
import unittest
from unittest import mock


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import publish_api_contract as publisher


class ContractPublisherTests(unittest.TestCase):
    def test_publishes_only_contract_and_guide(self):
        ftp = mock.MagicMock()
        ftp.pwd.return_value = "/public_html"
        with (mock.patch.object(publisher, "FTP_TLS") as tls,
              mock.patch.object(publisher, "upload") as upload,
              mock.patch.object(sys, "argv", ["publish_api_contract.py"]),
              mock.patch.dict(os.environ, {"CLOVERCODE_FTPS_PASSWORD": "test"})):
            tls.return_value.__enter__.return_value = ftp
            publisher.main()

        actual = [call.args[3].relative_to(publisher.ROOT) for call in upload.call_args_list]
        self.assertEqual(tuple(actual), publisher.FILES)
        self.assertEqual(tuple(actual), (
            Path("contracts/storage-api/openapi-v2.json"),
            Path("contracts/storage-api/contract.md"),
            Path("docs/clovercode-api-v2.md"),
        ))


if __name__ == "__main__":
    unittest.main()
