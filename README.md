# My AXA guide

A personal reading guide to AXA Philippines products. Not an official AXA page.

- `data.js` holds the product facts, one record per product.
- `index.html` is the site, `store.js` saves notes in the browser, `sw.js` makes it work offline.
- `files.js` stores and reads dropped files in the browser. `vendor/` is PDF.js and Tesseract.js (both Apache 2.0).
- `ask.js` answers questions by searching the guide, details, notes and files on the device. It is not an AI.
- `coach.js` holds ready-written sales coaching, inspired by ideas Sanjay Tolani teaches in public. He has not reviewed or endorsed it.
- `ai.js` is optional. It sends questions to Google's Gemini with the owner's own key, which stays in the browser.
- `study.js` arranges the text of a file for reading, with headings, questions and tables.
- `guide.js` shows a private study guide and premium table that the owner adds as a file. The guide itself never belongs in this repository.
- `sync.js` is optional. It syncs through a separate private repository. Never put an access key in this repository.
- Without sync, notes and files stay on each device. Never commit a notes backup: this repository may be public.
