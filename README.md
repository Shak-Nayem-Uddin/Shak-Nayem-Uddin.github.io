# Sk Nayem Uddin — portfolio

Live at **https://shak-nayem-uddin.github.io**

- Content (pages, sections, photos, contact details) is edited in the admin panel and stored in Google Sheets.
- The site reads that content, plus the achievement journal, from a Google Apps Script feed each time it loads.
- `data.json` is a recent copy of the feed, refreshed by the GitHub Action in `.github/workflows/refresh.yml`, used for a fast first paint and as a fallback.
- `img/` holds the original photos; new photos uploaded through the admin panel live in Google Drive.
- Visits are counted with Google Analytics (the "visits" block in `index.html`). The figures show in the admin panel's Visitors tab, for the owner only.
- `backup/apps-script/` is a copy of the Apps Script behind the feed and the admin panel. A new section type in `index.html` also needs a line in `TYPES` (Admin.html), in `SECTION_TYPES` (Code.gs) and in the Type list of the Web Sections tab.
