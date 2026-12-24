# Changelog

## 1.5.2

### Changed

- **A link to a forum post says what to copy.** Pasting (or sending the bot) the address of a forum
  thread names the site and says it isn't a download link. When one of your captcha sites is on the
  same site (a forum on `fora.example.eu`, its links on `lnk.example.eu`), it says to copy that link
  from the post. With no captcha sites set, it points to Settings → Downloads → Captcha sites.
  Linkarr still never opens the page.
- The message stays up longer and wraps across the screen on phones.

### Fixed

- **Wrong title? search finds series again.** Movies were listed first and the list shows eight, so a
  name with many movies (a singer's concert films) pushed every series off it. Movies and series now
  take turns, and a title that's exactly what you typed comes first.
- **Add another link to this show reads Base64 codes.** The box only took a plain MEGA link; a code
  is now decoded like in the paste bar, and a code with several links adds them all to the job.

## 1.5.1

### Fixed

- **"Permission denied" on a SABnzbd download.** When SABnzbd saves files as a user Linkarr can't delete
  for, Linkarr now checks first, touches nothing, and shows one alert with the fix (SABnzbd: Config →
  Folders → Permissions for completed downloads = 777). It picks the download up by itself once the
  permissions allow it.
- A copy across shares whose original can't be deleted no longer leaves a second copy in Linkarr's
  work folder, and a folder that fails halfway is put back together in SABnzbd's folder.
- The "some files are in …" alert no longer appears when no file was actually moved.

## 1.5.0

### Added

- **SABnzbd folder** (Settings → Downloads, off until you turn it on). Linkarr watches SABnzbd's
  completed folder and files finished Usenet downloads like the Inbox: a draft to check and start, or
  straight in when Linkarr is sure and **Start SABnzbd items without asking** is on. Telegram says
  "New from SABnzbd" and the card is tagged **From SABnzbd**.
- Only finished downloads are taken: `_UNPACK_`, `_FAILED_` and `_UNDERSIZED_` folders, folders with
  SABnzbd's `__ADMIN__` folder, `.nzb` and `.par2` files are skipped, and an item must keep the same
  size over two looks with nothing written for two minutes.
- **Only these category folders**: list SABnzbd categories (like `linkarr`) so Linkarr leaves the
  ones Sonarr and Radarr use alone.
- The folder must be mapped into the container (read/write). Setup check says when it isn't, and
  Linkarr refuses a folder that is the media folder, a library, the Inbox, the work folder, or
  SABnzbd's incomplete folder.
- A download on another share is moved file by file (copy, size check, delete), off the main thread.

## 1.4.1

### Fixed

- **A show tracked under the wrong folder** (Library showed "Gomorra" with the Family Matters poster).
  In Track all's list of folders it couldn't match, the Track this buttons remembered a folder by its
  place in the list. Tracking one folder takes it off the list, so a later Track this could save the
  show against the next folder down. Buttons now name the folder itself.
- A folder now belongs to one show: picking a show for a folder takes it off any other show that
  claimed it.
- **Stop** in the Tracker now lets go of the folder too, so Track all offers it again and a wrong pick
  can be redone.
- Match to show no longer uses a Tracker folder when Plex says that folder is a different show.

## 1.4.0

### Changed

- **Activity.** The paste bar stays at the top. History has its own button next to the page title.
  What needs you sits in boxed cards; on a wide screen Up next and Just landed move to a column on
  the right. The library is one "Goes to" drop-down instead of a row of chips. The big faded title
  behind Now downloading is gone.
- **Link picker.** One row per title. When a post has the same title in more than one quality, the
  qualities sit on that row as a toggle (with sizes), so you pick the title, then the quality.
  Titles you already have, and links already in the queue, wait in a quiet box below, unticked.
  A line at the bottom adds up what you ticked against the MEGA allowance left and the free disk
  space, and says whether it fits.

### Added

- **The files in the link, with the names they'll get.** Every draft shows the first three files
  from MEGA (the original names, odd folder names and all) and under each the folder and file name
  it will be moved to. Junk that gets deleted, files you unticked and archives say so instead. The
  details page lists every file. New endpoint: `GET /api/jobs/{id}/files`.
- **Tracker → Coming up** shows the episode number on each poster (like `S03E07`) and whether a
  monitored link already brings the show: **Link monitored**, **Monitoring stopped**, **Link gone**,
  or **Not monitored** (only when Monitored links is on). The Series list shows the same mark and the
  next episode's number.

## 1.3.0

### Added

- **Keep aside.** For something you want from MEGA but not in Plex yet (a show's specials, a random
  pack). It downloads as-is to `_Linkarr Hold` on the media share (the underscore sorts it first):
  no renaming, no TMDB match, no Plex or Jellyfin scan, no subtitles, no upgrade or duplicate checks.
  Archives are still unpacked. Each link gets its own folder, named after the link.
  - Pick **📦 Keep aside** on any draft (app or Telegram), or send `/aside LINK` (also
    `aside LINK` or `keep aside LINK`, Base64 codes too). Cerberus messages work the same way.
  - It stays there until you move it by hand, or use **Move to…** in History to put it in any library.
  - The library appears by itself once you have one other library. You can rename it or change its
    folder in Settings → Libraries.

## 1.2.3

### Fixed

- **Wrong show on a link called "Season 1".** Once you'd matched a "Season 200 - The Science of …"
  link to a show and ticked "do the same for every link named like this", every later link named just
  "Season N" went to that show too, so an Entourage season showed up as MasterClass. The remembered
  show now only fills in links shaped like the one you matched ("Season N - lesson name"). A plain
  "Season 1" link takes the show from its episode files ("Entourage.S01E01…") or from what the post
  says next to it, and waits for you to check it. With neither, Linkarr asks which show it is.
- **Pasting a post with hidden links.** Reddit and forums often put the MEGA address behind words
  ("Season 1"). Pasting such a post into the box now reads the addresses from the copied page, not
  just the words, and keeps each label with its link.
- **Telegram and hidden links.** A message with links behind words now gives the bot the addresses
  too. Reddit's backslashes in links (`ab\_cd`) are dropped.

### Added

- **Whole posts in Telegram.** Send the bot a message with several MEGA links and it lists them,
  ticked the same way as the app's picker (best quality, every season, not what you have), with
  **Add N ticked**, **Add all new** and **No thanks**. Seasons of one show become one job.
- **A link to a page explains itself.** Sending the bot (or pasting) a link to a Reddit post or another
  page says Linkarr doesn't open pages and to send the post's text instead.
- **Send to Linkarr with a selection** sends only the links inside what you selected, not every MEGA
  link on the page (a Reddit page also has links in its comments).

## 1.2.2

### Changed

- **Cerberus settings stay out of the way.** Settings → Telegram only shows the Cerberus section once a
  gateway address, token or secret is saved. To set one up from scratch, start the container with
  `LA_GATEWAY=1`.
- **Docs.** The README, `docs/features.md` and the Unraid notes match the app again: a tour of the pages,
  the free space check, the Telegram commands, and plain http on your home network.

## 1.2.1

### Added

- **Linkarr's line on Cerberus' Home screen.** With the Cerberus gateway set up, Linkarr keeps one line under its name on Home: what's waiting for you, what's downloading with a progress bar, or the last thing added. It's checked every 20 seconds and sent only when it changes. This needs Cerberus 0.7.0 or later.

## 1.2.0

### Added

- **Cerberus.** Linkarr can talk through a Cerberus gateway as well as Telegram.
  - Set it up in Settings → Telegram → Cerberus: the gateway address, its bot token and a webhook secret.
  - Everything the bot sends also goes to the gateway's Linkarr channel: job cards, questions, captcha links and the news.
  - Messages typed in that channel are answered there, the same way the bot answers them: paste a link, /status, /missing and so on.
  - Buttons work too. A tap comes back as the button's label and acts on the card it was on.
  - The gateway calls `/api/gateway/message` with the webhook secret. Without that secret, the endpoint refuses every call.
  - It works without a Telegram bot.

## 1.1.4

### Fixed

- **Tracker tabs on phones.** On a narrow screen the Series, Movies and Monitored links tabs were
  hidden (the rule meant to swap the Settings tabs for a dropdown hid every tab bar), so a phone could
  only reach Series. Tracker now keeps its tab bar on phones; Settings still uses its dropdown.

## 1.1.3

### Fixed

- **Monitored links tab.** Tracker always shows the Monitored links tab. It used to appear only once
  folder watch was on, and after turning it on in Settings the app kept its old copy of that switch,
  so the tab (and the Monitor this link button on a show's Details page) stayed hidden until a full
  page reload. Saving Settings now refreshes it, and with folder watch off the tab says so and has a
  Turn on button.

## 1.1.2

### Fixed

- **Posters for movies in Library.** Every library folder now gets its TMDB poster, not just tracked
  shows: a few dozen a minute in the background, so a big library is done in about an hour. Only a
  confident name match is used; anything else keeps its title card.

### Changed

- **MEGA meters** in the sidebar read "MEGA Storage, 207GB of 750GB used" and "MEGA Transfers, 2TB of
  12TB used", on lines that never wrap, and both bars fill up as you use them.
- **README** is short, with screenshots. The full feature list moved to `docs/features.md`.

## 1.1.1

### Fixed

- **Long posts lost most of their links.** Only the first 20 Base64 codes in a pasted post were decoded,
  and at most 40 links were read, so a thread with 100+ links came back with about 30. Now every code is
  decoded and up to 250 links are read from one paste (up to 400,000 characters, enough for a whole
  forum page).

## 1.1.0

### New

- **Title cards.** A show or movie without a poster gets a card in a muted colour picked from its name
  (the same show always gets the same colour), with the name on it, until the poster arrives. In Coming
  up, History and everywhere else a poster shows.
- **Posters for tracked shows.** Tracking a show saves its poster right away. Shows tracked before this
  update get theirs over the first few hours.
- **Library is a list you filter as you type.** Every folder in every library, with how many seasons
  are on disk, whether it's tracked, and what's missing. Tap one for its seasons and episode counts.
  **Search TMDB** is still there for what isn't in your library.
- **Track all my series:** a folder it can't match says what the episode files inside call the show,
  and Find searches for that. **Also rename the folder to the show's name** (off unless you tick it).
- **Your download site's logo:** upload a small picture in Settings → Accounts to show instead of the
  icon letters.
- **Back to the same thread for its new links:** the link picker leaves unticked what you already have,
  either links you downloaded before or titles (and seasons) already in a library folder, and says so.
  Tick one to get it again.
- Posters on TMDB search results in Library.

### Changed

- **Free space check** counts every download that's running, leaves room to unpack archives (about
  double their size), and checks the library drive too when it's a different disk. The alert says
  which drive is short.
- **Sign-in works over plain http** on your home network with nothing to set. Over HTTPS the cookie is
  still HTTPS-only. `LA_COOKIE_SECURE=1` makes it HTTPS-only always, `0` never.
- The first-run page says step by step where to find the setup code.
- The paste bar is off Library and History, which have their own search.
- Show dates read the same everywhere ("Sun, Nov 15"), and show status is in plain words ("Airing"
  instead of TMDB's "Returning Series").
- Alert titles say what went wrong ("This video won't play", not "A download got stuck").
- The menu no longer says "MEGA not signed in" under the MEGA allowance meters.

## 1.0.2

- MEGA storage (used of total) shows under the transfer allowance in the menu, and in
  **Check the allowance now**.
- Long show descriptions in search results wrap to two lines instead of running off the screen, so
  **Track this** and **Use this** stay in view.

## 1.0.1

- Track all my series: folders it can't match now have **Find** and **Track this** right in the list.
  Before, Find opened Library search, which had no way to track the folder.
- Track all matches more folders: a year at the end without brackets ("Gannibal 2022") and a note
  in brackets ("Family Plan (Korean)") no longer stop the match.
- The menu shows the MEGA account right after a restart, not only after opening Setup check.
- **Check the allowance now** reads the session MEGAcmd saves correctly, and says what went wrong
  instead of "Sign in first" when you are signed in.

## 1.0.0

First public release.

### New

- **Link picker.** Paste a whole post (or send it with Send to Linkarr) and pick which links to add.
  One quality per title is ticked, every season is ticked, captcha links are held. Nothing is added
  until you press Add.
- **Send to Linkarr.** A bookmark (Settings → Accounts) that sends the links on the page you're
  reading to your Linkarr. Android's Share menu does the same once Linkarr is installed.
- **Saved archive passwords** with `{year}`, `{title}`, `{Title}` and `{title_nospace}`.
- **Title not recognised:** search TMDB from the job and rename it before it's filed.
- **Jellyfin and Emby** library scans, with a Test button.
- **Password reset:** `docker exec linkarr python -m linkarr reset-password`.
- New look: one dark and one light theme, IBM Plex type, a Now Downloading banner, small posters for
  what's coming up in the Tracker.

### Changed

- Settings is now eight pages (Setup check, Libraries, Accounts, Media servers, Telegram, Downloads,
  Naming, System) with one Save bar. On a phone the pages are a drop-down.
- Activity puts everything that needs you in one list at the top, failed downloads included. A failed
  download no longer sits under Downloading.
- Nightly chat clear is off until you turn it on.
- No captcha sites are built in: add the ones you use in Settings → Downloads.
- The old themes (Poster, Poster Mono, Mono, Terminal) are gone; they show as Dark.
- Saved archive passwords are only in the backup that includes keys.

### Security

- Sign-in and the setup code lock after 5 wrong tries from one address and 20 overall.
- `LA_TRUSTED_PROXIES` sets whose `X-Forwarded-For` is believed.
