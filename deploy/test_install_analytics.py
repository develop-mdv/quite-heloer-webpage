import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location("installer",Path(__file__).with_name("install-analytics.py"))
installer=importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)

SAMPLE = """server {
    server_name quiet-helper.ru;
    listen 80;
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl; # managed by Certbot
    server_name quiet-helper.ru;
    root /var/www/quiet-helper/current;
    ssl_certificate /etc/letsencrypt/live/quiet-helper.ru/fullchain.pem;
    location / { try_files $uri $uri/ =404; }
    include /etc/nginx/snippets/quiet-helper-cloud-test.conf;
    location ~ "a{2}" { return 200 "}"; }
}
"""

class InstallTest(unittest.TestCase):
    def test_only_exact_https_block_modified_and_idempotent(self):
        changed=installer.insert_include(SAMPLE)
        inserted="\n    include "+installer.INCLUDE+";"
        self.assertEqual(changed.replace(inserted,""),SAMPLE)
        self.assertGreater(changed.index(installer.INCLUDE),changed.index("return 301"))
        self.assertEqual(installer.insert_include(changed),changed)
    def test_ambiguity_and_missing_root_rejected(self):
        for text in [SAMPLE+SAMPLE,SAMPLE.replace("443 ssl","80"),SAMPLE.replace("/var/www/quiet-helper/current","/tmp")]:
            with self.assertRaises(ValueError):
                installer.insert_include(text)
    def test_include_outside_target_rejected(self):
        with self.assertRaises(ValueError):
            installer.insert_include("server { include "+installer.INCLUDE+"; }\n"+SAMPLE)

if __name__=="__main__":
    unittest.main()
