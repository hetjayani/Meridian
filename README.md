# Meridian

Meridian is intended exclusively for Next Toppers courses across classes. Class 11 currently has the most complete chapter mapping. Other classes may require manual chapter corrections.

A Chrome extension for Next Toppers study tracking with lecture progress, notes, smart reminders and Study Autopilot.

## Features

- Lecture library, notes, modules and chapter browsing
- Timetable and weekly planner image imports with local OCR
- Editable lecture calendar and persistent reminders
- Study recommendations and configurable study sessions
- Local progress tracking and separate lecture and note completion indicators

## Build and load

Install Node.js and npm, then run

```sh
npm ci
npm run build
```

Open `chrome://extensions`, enable Developer mode and choose **Load unpacked**. Select the generated `dist` folder.

After rebuilding, reload Meridian and refresh open Next Toppers tabs.

## Development

```sh
npm run check
npm run lint
npm test
npm run qa
```

The browser tests require Playwright Chromium. Install it with `npx playwright install chromium` if needed.

## Timetable import

Open Timetable, upload the timetable and weekly planner images, and select **Analyse & sync**. Review the detected dates, times and chapter names before saving.

## License

MIT. See [LICENSE](LICENSE).
