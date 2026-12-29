# حط abou.ai فالويب

## 1) خود مفتاح مجاني
دخل لـ Google AI Studio (aistudio.google.com)، صايب API key. ما تحطوش فالكود وما تصيفطو لحد.

## 2) جربو فحاسوبك (PowerShell)
```powershell
npm install
npm run build
pip install -r server/requirements.txt
$env:AI_API_KEY="المفتاح ديالك"
python server/app.py
```
حل http://localhost:5000

## 3) طلعو لـ GitHub
```powershell
git init
git add .
git commit -m "abou.ai"
git branch -M main
git remote add origin https://github.com/USERNAME/abou-ai.git
git push -u origin main
```

## 4) Render
1. render.com ثم New ثم Web Service، واختار الـ repo.
2. Language: **Docker** — Instance: **Free**.
3. Environment Variables: `AI_API_KEY` = المفتاح.
4. Deploy. غادي يعطيك رابط `onrender.com`.

## إعدادات اختيارية
| المتغير | الافتراضي | الدور |
|---|---|---|
| `AI_MODEL` | `gemini-3.8-flash` | اسم النموذج |
| `AI_BASE_URL` | Gemini | أي API متوافق مع OpenAI |
| `RATE_PER_MINUTE` | 6 | لكل زائر |
| `RATE_PER_DAY` | 200 | لجميع الزوار |

## خاصك تعرف
- الخطة المجانية ديال Render كتنعس من بعد 15 دقيقة، وأول زيارة من بعدها كتسنى قرابة دقيقة.
- الحصة المجانية ديال Gemini محدودة، وتقدر تشوفها فـ AI Studio. وأسئلة الخطة المجانية ممكن Google تستعملها، فما تكتبش فيها معلومات حساسة.
