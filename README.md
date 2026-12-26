# 記録 (Kiroku)

Your own record of media, places, food, people, classes and work.

**Already set up an earlier version (Nightshelf or Lorebook)?** Just upload these files over the old ones. Keep your repositories, address and token; your entries stay. (Installed apps may keep the old name until reinstalled.)

## 1. Put it on GitHub (your website)
1. Sign in at github.com and create a new repository named `kiroku`. Choose **Public** (free GitHub Pages needs that). Only the app's code goes here, never your diary.
2. Unzip the download. On the new repository page choose **uploading an existing file**, drag in **all the files** (not the folder), and press **Commit changes**.
3. Go to **Settings > Pages**. Under Source pick **Deploy from a branch**, choose `main` and `/ (root)`, and save.
4. After a minute or two your site is at `https://YOURNAME.github.io/kiroku/`.

## 2. Install it
- **Computer (Chrome or Edge):** open your site and click the install icon in the address bar. It gets its own window and icon.
- **Mac (Safari):** File > Add to Dock.
- **iPhone:** open in Safari, Share > Add to Home Screen.
- **Android:** open in Chrome, menu > Install app.

## 3. Link your devices (sync)
1. Create a second repository named `kiroku-data`. Choose **Private** and tick **Add a README file**.
2. Open github.com/settings/personal-access-tokens/new (a fine-grained token).
3. Name it `kiroku`, pick an expiration date, and under Repository access choose **Only select repositories > kiroku-data**.
4. Under Permissions > Repository permissions, set **Contents** to **Read and write**. Generate and copy the token.
5. In the app, on each device: **Settings**, enter `YOURNAME/kiroku-data`, paste the token, press **Save and sync**.

Treat the token like a password. When it expires, make a new one and paste it in again.
On iPhone, the home screen app keeps its own storage, so enter the token inside the installed app.

## Moving your entries from the claude.ai version
In the old version: **My shelf > Download backup**. In this app: **Settings > Restore or import a backup**. Custom cover images do not carry over.

## Photos and storage
Uploaded photos are kept on the device, which has limited room (roughly a hundred or more photos). Download a backup now and then. The backup contains everything, including your notes about people, so keep it to yourself.

## Where the art comes from
Anime and manga covers and characters come from AniList. Movie posters come from Wikipedia. A search matches by title, so a cover can occasionally be wrong; you can upload your own on the title's page.
Bookshelf spines are drawn in the series' color. They are not scans of the real spines.
