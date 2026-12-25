# PG Rent Management (v4.6)

A lightweight, fast, and installable **Progressive Web App (PWA)** designed for managing PG (Paying Guest) rent and related details seamlessly across all devices.

> **Status:** Tested and verified across **Android**, **iPhone (iOS)**, and **Desktop** browsers.

## 📱 Download & Access

Choose the option that works best for your device:

### 🤖 Android (APK)

Download and install the latest Android package directly:

* [**Download APK**](https://github.com/7-Paarth/PG-RENT/tree/main/APK%20for%20andriod%20users)

* *Note: Since this app is distributed outside the Play Store, you may need to allow "Install from unknown sources" in your browser or file manager settings.*

### 🍏 iPhone (iOS) & 💻 Desktop

Use the live web app directly in your browser (no app store required):

* [**Open Web App**](https://lively-unit-f523.paarthag2008.workers.dev/)

#### How to Install as an App (Recommended)

Because this is a Progressive Web App (PWA), you can install it directly to your home screen or desktop for a native app experience:

* **iPhone / iPad (Safari):** Open the website link $\rightarrow$ Tap the **Share** button $\rightarrow$ Select **Add to Home Screen**.

* **Desktop (Chrome / Edge):** Open the website link $\rightarrow$ Click the **Install** icon in the address bar (on the right side).

## ✨ Key Features

* **Private Accounts (Register & Login):** Secure user authentication ensures that all data you upload stays strictly private and exclusive to your account.

* **Offline-First & Auto Cloud Sync:** Works seamlessly even without an internet connection. Any changes you make offline are saved locally and automatically synced to the cloud once you are back online.

* **Local Backup Support:** Export and save a backup file of your data directly to your device anytime for extra peace of mind.

* **Cross-Platform:** Works smoothly on Android (native APK wrapper / TWA), iOS, and Desktop.

* **Installable PWA:** Includes a web app manifest, maskable icons, and service worker support for instant loading.

* **Lightweight & Fast:** Single-page architecture (`index.html`) with minimal overhead (\~88 KB total uncompressed).

* **Verified Android App Links:** Configured with `.well-known/assetlinks.json` for seamless integration between the web domain and the Android app.

## ⚙️ How It Works

1. **Account & Data Privacy:**
   When you open the app, you register or log in with your account. Every record you add or update is linked exclusively to your profile, so nobody else can access your data.

2. **Offline Caching (`sw.js` & Local Storage):**
   The Service Worker (`sw.js`) caches the app interface locally on your device so it opens instantly—even with zero internet connection. Any rent entries or edits made offline are queued and stored safely on your device.

3. **Automatic Cloud Sync:**
   As soon as your device reconnects to the internet, the app automatically syncs your locally saved changes with the cloud backend, keeping your data up to date across your phone and desktop.

4. **Manual Backup:**
   In addition to cloud sync, you can download a standalone backup file at any time, giving you an extra copy that you control directly.

5. **Deployment & Android Integration:**
   The live web app is served globally via **Cloudflare Workers**. For Android users, `.well-known/assetlinks.json` verifies the domain ownership so the APK launches in a clean, full-screen app window without browser bars.

## 📂 Project Structure

```
pg-rent-site-v4/
├── .well-known/
│   └── assetlinks.json        # Android Digital Asset Links for TWA / APK verification
├── icons/
│   ├── icon-192.png           # App icon (192x192)
│   ├── icon-512.png           # App icon (512x512)
│   └── icon-maskable-512.png  # Adaptive / maskable icon for Android
├── _headers                   # Custom HTTP headers configuration
├── config.js                  # App configuration settings
├── index.html                 # Main application UI and logic
├── manifest.webmanifest       # PWA metadata and install configuration
└── sw.js                      # Service worker for caching and offline support
```

## 🛠️ Tech Stack

* **HTML5 / CSS3 / JavaScript**

* **Progressive Web App (PWA)** (Service Worker + Web App Manifest)

* **Cloudflare Workers** (Hosting & Backend)

* **Android APK** (Trusted Web Activity / WebView wrapper verified via `assetlinks.json`)

## 📝 Changelog

* **v4.6** — Current tested release across Android APK, iOS Safari, and Desktop browsers with Register/Login, Offline-first Cloud Sync, and Local Backup support.
