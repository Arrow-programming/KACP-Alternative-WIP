"""Single-process API runner: V1 compatibility plus V2 routes.

Run with the same runtime configuration as bridge.py. The production service
uses this runner for V1 compatibility and V2 routes.
"""

import sys
from pathlib import Path

# The production service uses Python's isolated mode. Add only this package.
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bridge
import v2_policy
import v2_images
import v2_social
from v2_code import V2CodeMixin
from v2_content import V2ContentMixin
from v2_discovery import V2DiscoveryMixin
from v2_images import V2ImageMixin
from v2_policy import V2PolicyMixin
from v2_records import configured_store
from v2_social import V2SocialMixin
from v2_storage import V2StorageMixin


class Handler(V2PolicyMixin, V2DiscoveryMixin, V2ContentMixin, V2ImageMixin, V2CodeMixin,
              V2StorageMixin, V2SocialMixin, bridge.Handler):
    pass


if __name__ == "__main__":
    v2_policy.ACTIVE = v2_policy.configured_policy()
    records = configured_store()
    v2_social.RECORDS = records
    v2_images.TICKET_RECORDS = records
    bridge.main(Handler)
