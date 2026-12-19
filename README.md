# YT Sub Manager

A browser extension that organizes YouTube channels into categories. Each category gets its own subscription-style feed with videos, Shorts, and live streams, plus infinite scroll and a "Subs only" filter.

## Build

Requires PowerShell (`pwsh` recommended):

```powershell
pwsh ./build.ps1
```

Builds unpacked folders `dist/chrome/` and `dist/firefox/`, plus versioned `.zip` packages for each.

## Install

Load the built unpacked folder (or unzip the matching release zip first):

- **Chrome / Edge:** `chrome://extensions` -> enable **Developer mode** -> **Load unpacked** -> select `dist/chrome/` (or the unzipped Chrome folder).
- **Firefox:** `about:debugging#/runtime/this-firefox` -> **Load Temporary Add-on** -> select `dist/firefox/manifest.json` (or `manifest.json` from the unzipped Firefox folder).

## Use

- Visit a YouTube channel and click the folder icon next to **Subscribe** to add it to a category.
- On `/feed/subscriptions`, use the category chips to open each category's feed.
- Manage categories and channels from the extension's options page.
