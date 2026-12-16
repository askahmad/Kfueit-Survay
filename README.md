# KFUEIT Survey Auto-Completer

A Manifest V3 Chrome Extension to automate completing pending course evaluation and student feedback surveys on the **My KFUEIT** student portal (`https://my.kfueit.edu.pk/dashboard/student/surveys/links` and `https://survey.kfueit.edu.pk/`).

## Features

- **Mode A — Single Survey Auto-Fill:** Fills the currently open survey form with one click (with optional auto-submit or manual review).
- **Mode B — Batch Auto-Complete:** Starts from the `/dashboard/student/surveys/links` table, opens each pending (`No`) survey, fills all ratings & comments, submits after a configurable delay, and repeats until all surveys are completed.
- **5 Rating Profiles:** Natural Positive Mix, Balanced Mix, Strongly Agree, Agree Only, and Neutral/Average.
- **4 Review / Comment Styles:** Smart Context-aware feedback, Short & Crisp, Custom Text, or Skip Comments.
- **Safety Controls:** Persistent state via `chrome.storage.local`, configurable submit delay (`1.0s`–`4.0s`), live floating status badge, emergency **Stop Automation** button, and max-retry safeguard.

## Installation (Unpacked)

1. Open `chrome://extensions/` in Google Chrome.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select this repository folder.
4. Open `https://my.kfueit.edu.pk/dashboard/student/surveys/links` and use the extension popup.
