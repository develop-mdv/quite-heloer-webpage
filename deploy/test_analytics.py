import datetime as dt
import gzip
import importlib.util
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location("analytics",Path(__file__).with_name("analytics-report.py"))
analytics=importlib.util.module_from_spec(spec)
spec.loader.exec_module(analytics)

class AnalyticsTest(unittest.TestCase):
    def test_only_allowed_events_and_dates_including_rotation(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            (root/"events.log").write_text("2026-12-22 /__qh_metrics/page\n2026-12-22 /__qh_metrics/stable\n2026-12-22 /__qh_metrics/beta\n2026-12-22 /__qh_metrics/page?secret=1\n2026-12-22 /__qh_metrics/unknown\n2026-12-99 /__qh_metrics/page\n")
            with gzip.open(root/"events.log.2.gz","wt") as f:
                f.write("2026-12-21 /__qh_metrics/page\n2026-11-01 /__qh_metrics/stable\n")
            (root/"events.log.extra").write_text("2026-12-22 /__qh_metrics/page\n")
            result=analytics.counts(root,2,dt.date(2026,12,22))
            self.assertEqual(result["events"],{"page":2,"stable":1,"beta":1})
            self.assertEqual(result["byDay"]["2026-12-21"]["page"],1)
    def test_missing_is_not_zero(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(FileNotFoundError):
                analytics.counts(d,30,dt.date(2026,12,22))
    def test_installer_filter(self):
        self.assertTrue(analytics.INSTALLER.fullmatch("Quiet-Helper-Setup-0.3.0-beta.1-x64.exe"))
        self.assertFalse(analytics.INSTALLER.fullmatch("SHA256SUMS.txt"))

if __name__=="__main__":
    unittest.main()
