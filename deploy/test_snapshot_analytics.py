import datetime as dt
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('snapshot',Path(__file__).with_name('snapshot-analytics.py'))
snapshot=importlib.util.module_from_spec(spec);spec.loader.exec_module(snapshot)

NOW=lambda:'2026-12-22T18:35:00Z'
DAY=lambda:dt.date(2026,12,22)
class Report:
    def counts(self,path,days,today):
        assert days==30
        return {'period':{'from':'2026-11-23','through':'2026-12-22'},'byDay':{},'events':{'page':0,'stable':0,'beta':0}}
    def github_downloads(self):
        return [{'tag':'v0.2.0','asset':'Quiet-Helper-Setup-0.2.0-x64.exe','download_count':16}]
class SnapshotTest(unittest.TestCase):
    def test_partial_failure_and_last_known_github(self):
        with tempfile.TemporaryDirectory() as d:
            target=Path(d)/'summary.json'
            report=Report()
            good=snapshot.refresh(report,target,NOW,DAY)
            self.assertEqual(good['site']['data']['events']['page'],0)
            self.assertFalse(good['github']['stale'])
            target.write_text(json.dumps(good))
            with patch.object(report,'github_downloads',side_effect=TimeoutError()):
                partial=snapshot.refresh(report,target,NOW,DAY)
                self.assertTrue(partial['github']['stale'])
                self.assertEqual(partial['github']['installers'][0]['download_count'],16)
            with patch.object(report,'counts',side_effect=FileNotFoundError()):
                self.assertIsNone(snapshot.refresh(report,target,NOW,DAY)['site'])
    def test_atomic_snapshot_mode_and_no_temp_files(self):
        with tempfile.TemporaryDirectory() as d:
            target=Path(d)/'summary.json';target.write_text('old')
            with patch.object(snapshot.os,'fchown'):
                snapshot.publish(target,{'site':None,'github':None},123)
            self.assertEqual(target.stat().st_mode & 0o777,0o640)
            self.assertEqual(json.loads(target.read_text()),{'site':None,'github':None})
            self.assertEqual(list(Path(d).iterdir()),[target])
if __name__=='__main__':unittest.main()
