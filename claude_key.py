"""Run on PythonAnywhere: saves the Claude key next to the other keys and restarts the site."""
import getpass
import json
import os
from pathlib import Path

saved = Path(__file__).resolve().parent / "server" / "data" / "env.json"
if not saved.exists():
    raise SystemExit("No saved keys found here. Nothing was changed.")
print("Paste the Claude key and press Enter. It does not show, that is normal.")
key = getpass.getpass("Claude key: ").strip()
if not key.startswith("sk-ant-"):
    raise SystemExit("That does not look like a Claude key (sk-ant-...). Nothing was changed.")
env = json.loads(saved.read_text())
env["CLAUDE_API_KEY"] = key
saved.write_text(json.dumps(env))
os.chmod(saved, 0o600)
user = getpass.getuser().lower()
wsgi = Path(f"/var/www/{user}_pythonanywhere_com_wsgi.py")
if wsgi.exists():
    wsgi.touch()
print("Done. The site is restarting.")
