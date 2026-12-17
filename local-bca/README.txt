BCA semester 5 and 6 preview
With the repository dependencies installed, run from the project folder

node local-bca/build.mjs
node local-bca/serve.mjs

Subject data comes from the 2026–27 Bagalkot University BCA program tables on PDF pages 7 and 8. COM4 is a local key. All people, teaching assignments, attendance and schedules are examples. Semester 6 starts with no scheduled classes. Open /curriculum after choosing a portal.

Open http://localhost:5177/preview/home and choose a role. Use the selector at the top to switch. No password or npm install is needed. Stop the server with Ctrl+C.

This is a separate, prebuilt sample using fictional records. It requires Node.js. Changes are isolated by role in the current browser tab and disappear when you close it. Reset clears the preview tab's sample state. Use one of the sample roles, never real credentials or personal data.

Live Supabase, realtime delivery, external AI providers, file storage, password changes and database procedures are not connected. The server listens only on loopback. Production and the original project remain separate.

Local ERP AI
Choose Student, then use the preview student selector to compare Asha, Tara and Jay. On the dashboard open the progress card and ask about your progress or a paper. The 75% attendance cue is a planning example, not a college rule. SGPA compares the two most recent recorded results.
Run node local-bca/train.mjs from the project folder to reproduce the paper classifier. It uses only course codes, names and hand-written aliases. Student records are read at question time and are never part of the training set. The classifier selects a paper, then the app reads its published assessment details. It cannot predict grades.
