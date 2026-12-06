# SAT Ink

Exam-style SAT practice built from the official College Board Question Bank exports.

- **Full adaptive tests**: 18 Math and 8 English. Module 1 is a mix, and your score on it decides whether module 2 is Hard or Medium, like the real test. You get one total score at the end.
- **Math modules**: 59 (21 Medium, 18 Hard, 20 Mixed). Each has 22 questions and 35 minutes, with Desmos beside every question.
- **English modules**: 30 (11 Medium, 11 Hard, 8 Mixed). Each has 27 questions and 32 minutes, with the real test's mix of question types in the real order.
- **English topic sets**: 51 extra sets made from the remaining English questions, grouped by question type.
- **Exam mode or practice mode** for any module. Practice mode checks each answer right away. You get one more try if you're wrong, then the explanation.
- **After every module**: your score, the topic of each question, and the official explanation.
- **Mistake book**: one for Math and one for English. Wrong answers go in automatically. Practise them, and each one you fix is marked fixed.
- **Focus next**: your weakest topics, updated after every module.
- Pages for **Desmos tricks** and an **English guide**.

Progress is saved separately in each person's browser. Anyone you share the link with gets their own progress, and nobody sees anyone else's. To move your own progress to another device, use **Backup**.

## Put it online with GitHub Pages (free)

1. Sign in at github.com, then go to **New repository**. Name it `sat-ink`, set it to **Public**, and click **Create repository**.
2. On the new repository page, click **uploading an existing file**.
3. Unzip `sat-ink.zip` on a computer. Open the unzipped folder, select **everything inside it** (`index.html`, `app.js`, `style.css`, the two icon images, `README.md`, and the `pages` and `data` folders), and drag it all into the upload box. Wait until every file shows, then click **Commit changes**.
4. Go to **Settings → Pages**. Under "Build and deployment", set **Source** to *Deploy from a branch* and **Branch** to `main` with folder `/ (root)`. Click **Save**.
5. After 1–2 minutes your site is live at `https://YOUR-USERNAME.github.io/sat-ink/`. On iPad, open it in Safari and use **Share → Add to Home Screen** so it works like an app.

Note: opening `index.html` by double-clicking it won't work, because browsers block it from loading the question files from your disk. Open it through GitHub Pages instead.
