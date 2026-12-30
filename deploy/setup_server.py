"""Run once on PythonAnywhere, after the web app has been created: asks for the keys and connects the app."""
import getpass
import json
import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
user = getpass.getuser()
wsgi = Path(f"/var/www/{user.lower()}_pythonanywhere_com_wsgi.py")
if not wsgi.exists():
    sys.exit("No web app yet. Create it first in the Web tab (Manual configuration), then run this again.")

saved = HERE / "server" / "data" / "env.json"
saved.parent.mkdir(parents=True, exist_ok=True)
if saved.exists() and input("Keys are already saved. Enter new ones? (y/N) ").strip().lower() != "y":
    env = json.loads(saved.read_text())
else:
    print("Paste each value and press Enter. Hidden values do not show, that is normal.")
    gemini = getpass.getpass("Gemini key: ").strip()
    if not gemini:
        sys.exit("The Gemini key is needed. Nothing was changed.")
    env = {"AI_API_KEY": gemini, "AI_MODEL": "gemini-3.5-flash-lite", "HTTPS_ONLY": "1"}
    env["SMTP_USER"] = input("Gmail address that sends the codes: ").strip()
    env["SMTP_PASSWORD"] = getpass.getpass("Gmail app password: ").strip()
    account = re.search(r"[0-9a-fA-F]{32}", input("Cloudflare Account ID (Enter to skip pictures): "))
    if account:
        env["CF_ACCOUNT_ID"] = account.group()
        env["CF_API_TOKEN"] = getpass.getpass("Cloudflare API token: ").strip()

with open(saved, "w", opener=lambda p, f: os.open(p, f, 0o600)) as out:
    json.dump(env, out)
os.chmod(saved, 0o600)

wsgi.write_text(f'''import json
import os
import sys

os.environ.update(json.load(open({str(saved)!r})))
sys.path.insert(0, {str(HERE / "server")!r})
from app import app as application
''')
print("\nDone. Now press the green Reload button in the Web tab.")
