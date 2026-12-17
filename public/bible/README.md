# Bible texts

- `kjv.json` — King James Version (public domain).
- `ceb.json` — Cebuano Bible (Ang Biblia / Cebuano CBV, public domain; source: Beblia Holy Bible XML Format, which links to CCEL).

The JSON files were converted from the public-domain XML files at
https://github.com/Beblia/Holy-Bible-XML-Format. Book names were mapped to
standard English and Cebuano names. These files are loaded only when the Bible
reader is opened and are cached by the app's service worker after the first visit.
