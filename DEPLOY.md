# Website Live Karne Ka Tareeqa (Render Free Plan)

Site abhi aap ke computer par hai. Internet par lane ke liye ye steps follow karein.
Total time: 15-20 minute. Koi payment nahi (free plan).

## Step 1 — GitHub account (agar hai to skip)
1. https://github.com/signup par jao.
2. Apni email se account banao.

## Step 2 — Code GitHub par dalna (main madad karunga)
Ye step main aap ke sath beth kar karwaunga — aap sirf login karke mujhe batayena
jab login ho jaye. Code aap ke computer se aap ke GitHub account me jayega.

## Step 3 — Render par free account
1. https://render.com par jao → "Get Started".
2. "GitHub" se sign up karo (same account).

## Step 4 — Website deploy
1. Render dashboard → "New" → "Web Service".
2. Apna GitHub repo select karo.
3. Render khud `render.yaml` parh lega (main bana chuka hoon).
4. Ye 3 values khud dalni hain:
   - APP_ORIGIN = aap ka render URL (deploy ke baad milta hai, jaise https://shaheer-portfolio.onrender.com)
   - ADMIN_EMAIL = muhammadshaheer009988@gmail.com
   - ADMIN_PASSWORD = aap ka admin password (jo abhi use kar rahe ho)
5. "Create Web Service" dabao. 5-10 minute me website live.

## Step 5 — Google par dikhana
1. https://search.google.com/search-console par jao.
2. Aap ke render URL ko add karo aur sitemap submit karo (sitemap.xml already bani hai).
3. Google 1-2 hafton me khud index kar lega (koi "publish" button nahi hota).

## Zaroori note (imandari se)
- Free plan par server 15 min idle ke baad "so" jata hai — pehli visit 30-50 second late khulti hai.
- Free plan par database restart par reset ho sakti hai. Jab website achi chalne lage
  to $5/mah plan le lena behtar hoga (data kabhi nahi jayega).
- Baad me apna domain (jaise shaheerdev.com) Render me 1 click me lagg jata hai.

## Kya main khud kar sakta hoon?
- Account banana aur login: aap (GitHub/Render login aap ka hona chahiye).
- Baqi sari technical tayyari: main ne kar di hai (render.yaml, health check, env template).
- Step 2 (code upload) me main aap ke sath beth kar karwaunga.
