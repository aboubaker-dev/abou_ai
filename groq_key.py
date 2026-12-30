"""Run on PythonAnywhere: saves the Groq key next to the other keys and restarts the site."""
import getpass
import json
import os
from pathlib import Path

saved = Path(__file__).resolve().parent / "server" / "data" / "env.json"
if not saved.exists():
    raise SystemExit("No saved keys found here. Nothing was changed.")
print("Paste the Groq key and press Enter. It does not show, that is normal.")
key = getpass.getpass("Groq key: ").strip()
if not key.startswith("gsk_"):
    raise SystemExit("That does not look like a Groq key (gsk_...). Nothing was changed.")
env = json.loads(saved.read_text())
env["GROQ_API_KEY"] = key
saved.write_text(json.dumps(env))
os.chmod(saved, 0o600)
user = getpass.getuser().lower()
wsgi = Path(f"/var/www/{user}_pythonanywhere_com_wsgi.py")
if wsgi.exists():
    wsgi.touch()
print("Done. The site is restarting.")
