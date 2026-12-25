# Changelog

## 0.6.9 (2026-12-25)

**Changed**
- **Search waits until you stop typing**, longer on TVs, where letters come slowly. Enter searches straight
  away.
- **Music sent to a TV opens its player.**

**Fixed**
- Samsung TVs were called "Safari" in "Play on another device": now "TV".
- On TVs, long names in the sidebar were cut off: it's wider, and they go on a second line.

To update: the server (pull the new image).

## 0.6.8 (2026-12-25)

**Changed**
- **Albums that aren't found are looked for again** by themselves: after half an hour, then with longer
  gaps, for about a week.

**Fixed**
- **Albums by an artist new to Lidarr** were searched for before Lidarr had their songs, so it turned down
  everything it found. Tuna now waits for them.

To update: the server (pull the new image).

## 0.6.7 (2026-12-25)

**Changed**
- **On TVs, an album you don't have opens on Get:** OK again asks for it, and the highlight stays there.

To update: the server (pull the new image).

## 0.6.6 (2026-12-25)

**Changed**
- **On TVs, the sidebar stays open**, and moving in it is quicker.

**Fixed**
- On TVs: more room round the cover of what's playing in the sidebar, so its edge isn't cut off.

To update: the server (pull the new image).

## 0.6.5 (2026-12-25)

**New**
- **TVs, made for the remote:** the sidebar is a strip of icons that opens when you go left to it, with
  what's playing first in it. Playing something opens the player.
- **A new highlight on TVs:** buttons turn white and covers get a white frame, instead of the purple
  squares.
- **Lyrics on the TV** keep what's being sung in the middle and move gently. Lines that go by quickly
  are shown two at a time.

**Changed**
- **The TV player fills the screen** when its controls go, and makes room for them when they're back.

**Fixed**
- **The remote goes where you'd expect:** left and right stay in the row, up and down go one row at a
  time, each page starts on its first cover or Play, and Back returns to where you were.
- On TVs: Back closes an open menu, menus open next to their button, and no scroll bars.

To update: the server (pull the new image).

## 0.6.4 (2026-12-25)

**New**
- **Samsung TVs from 2020 and 2021.** They get a version of Tuna's pages built for their older browser.
- **A player for the TV:** the cover, the song in large letters, the lyrics or what's next, across the
  whole screen. The controls fade while the music plays; any key on the remote brings them back.
- **A screensaver:** the player opens by itself after a minute without the remote (five when paused),
  and moves a little every minute.

**Fixed**
- **The Samsung app couldn't be installed:** its ID was one character too long.
- On TVs, the remote no longer stops on the sidebar's edge, and what it moves to is no longer hidden
  behind the player.

To update: the server (pull the new image). On a Samsung TV, install the app.

## 0.6.3 (2026-12-25)

**New**
- **Live albums and compilations**, in Search and on artists' pages, each in their own section. Get
  works for them, and for singles and EPs, which Lidarr usually leaves out: Tuna adds just the one
  asked for.
- **Search by artist:** an artist's name also finds their albums and songs, not only titles with
  those words. Artists in your library come first.
- **Show all** next to "Not in your library", on an artist's page.

**Fixed**
- **An artist in your library showed only the albums you have** when MusicBrainz was busy. The page
  now opens on your albums and the rest comes in by itself, in Search too.
- Artists with more than 100 releases had some missing.

To update: the server (pull the new image).

## 0.6.2 (2026-12-01)

**Fixed**
- **An album you don't have, on phones:** each song's Get (+) is on its own row again, not on the
  song below.

To update: the server (pull the new image).

## 0.6.1 (2026-12-01)

**Fixed**
- **Albums and Artists in your library scroll smoothly**, however big the library: only the cards
  near the screen are drawn. Albums shows every album (it stopped at 500).
- **The reef keeps still:** its bubbles bob for ten seconds or so as it comes on screen, then stop,
  so Home doesn't keep the screen busy.

To update: the server (pull the new image).

## 0.6.0 (2026-11-30)

**New**
- **A new Home:**
  - **Today's catch:** the mixes made for you (Fresh catch first, your Daily mixes, Not played yet, the
    Liked songs mix, Blends) as covers on a curve that goes round, in a box that takes the colour of
    the one in the middle. Drag or flick through them, tap one to bring it to the middle, tap the
    middle one to open it.
  - **In your net:** where you paused on another device (with how far in), Liked songs, and what you
    played from lately, each with one fact and the download mark.
  - **New for you:** albums new in the library and suggestions with Get.
  - **The reef:** your artists as bubbles, sized by the time you listened this month.
  - **Your years**, then **Something different**. No rows that scroll sideways.
- **Downloads keep up:** a downloaded playlist, Liked songs, album or Fresh catch gets its new songs
  (and drops the ones that left) as the app opens or comes back. Fresh catch, Not played yet and your
  years can be downloaded, so a downloaded Fresh catch is the new week's every Monday.

To update: the server (pull the new image).

## 0.5.21 (2026-11-30)

**Changed**
- **Where you left off, from the phone in your pocket too:** with Tuna out of sight or the screen
  locked, the iPhone and Android apps tell the server which song is playing and where (as songs
  change or pause, and every 15 s), so another device picks up from there.

To update: the server (pull the new image) and the iPhone and Android apps.

## 0.5.20 (2026-11-30)

**New**
- **Pick up where you left off, on any device:** the server keeps what you played last and where
  in the song (through restarts). Tuna opening or coming back to the front, with nothing playing,
  has it ready there, paused; press play to carry on. Music playing where you are is never
  replaced, and a song playing on another of your devices shows as before.

To update: the server (pull the new image).

## 0.5.19 (2026-11-30)

**New**
- **Without the server, a full player:** on the apps' own Downloads page, the player bar opens the
  player as Tuna has it: the cover in its colour, a progress bar to drag, shuffle, repeat and
  what's next.

**Changed**
- **Phones: the speaker button opens the phone's own list** (AirPods, the car, AirPlay; Chromecasts
  on Android) straight away. Your other devices with Tuna open are in the player's menu, under
  "Play on another device".

To update: the server (pull the new image) and every app.

## 0.5.18 (2026-11-30)

**New**
- **You can see what's downloaded:** a small filled arrow before a downloaded song's artist (in
  lists and the player), and before the subtitle of an album, playlist or Liked songs that's on
  the device whole (in your library, on Home and in the sidebar).

**Fixed**
- **Storage in Settings shows for admins even when it can't load**, with why (Lidarr not
  connected, or too slow) and Try again, instead of not showing at all.

To update: the server (pull the new image).

## 0.5.17 (2026-11-30)

**Changed**
- **A song's menu is shorter:** like, download and share sit as icons at the top, and Change cover
  and Wrong song are behind one "Fix…" row. In the player, the song playing has no Play next or
  Add to queue, nor Go to album and Go to artist (its title and artist lead there).

To update: the server (pull the new image).

## 0.5.16 (2026-11-30)

**New**
- **Share a song:** in its menu (and the player's). The link is the song's song.link page, which
  opens it in whatever the other person uses (Spotify, Apple Music, YouTube…), found through
  Deezer when you press Share; a song Deezer doesn't have gets a YouTube search. Phones open their
  share sheet; computers copy it.

**Fixed**
- **Fresh catch reaches its number:** a song that can't be found makes way for another, and the
  ones still on their way show in the list, greyed, until they're here.
- **Play together's link** shares and copies in the apps too.

To update: the server (pull the new image) and every app.

## 0.5.15 (2026-11-29)

**Fixed**
- **Away from home, the tunnel comes back after Tuna's been out of sight a few minutes:** it's given
  time to reach the server again before being started afresh, and the two checks (coming back, and
  the network changing) no longer stop each other's tunnel, which left Tuna without one for a
  minute or more.
- **A tunnel that's up isn't switched off because one check failed** (the network changing while
  music plays out of sight, say): it's checked again, started afresh once, and only then stopped.
  Started afresh, it keeps its address.

**Changed**
- **The log's request lines:** with `LOG_LEVEL=debug`, one line for each request, with what was
  asked, the answer and how long it took (`GET /api/home 200 (84 ms)`), in place of Fastify's.

To update: the server (pull the new image) and the iPhone and Android apps.

## 0.5.14 (2026-11-29)

**Changed**
- **Home opens at once, even after the server restarts:** each person's Home is kept on the server
  and built again in the background, once it's a minute old or straight after a play, a like or a
  playlist change. The page picks up the newer one by itself.
- **ListenBrainz's suggestions are asked for once a day** and kept on disk, like Not played yet;
  Liked songs are counted without fetching them all each time.

To update: the server (pull the new image).

## 0.5.13 (2026-11-29)

**Changed**
- **Faster over mobile data:** the server's answers are packed small (a big Liked songs to about a
  tenth); an artist's page matches its popular songs among the artist's own and keeps what
  MusicBrainz and Last.fm say for a day; an album page whose songs the server knows comes in one
  answer, not two.
- **Away from home on mobile data, straight through the tunnel:** an address that only works at
  home isn't tried first (that waited a few seconds).
- **Albums on phones show their songs' numbers**, so the names aren't at the edge.
- **Top songs' picture:** the gold fish clear of the ones circling it.

To update: the server (pull the new image) and the iPhone and Android apps.

## 0.5.12 (2026-11-29)

**Changed**
- **An artist's popular songs are their most played everywhere** (Last.fm), in its order: the ones
  here play, the others show among them, greyed, with Get.

**New**
- **The iPhone and Android apps tell Tuna's log what their tunnel did** away from home: out of sight,
  back after how long, woken where it was or started afresh, and how long that took. Debug lines:
  they're written with `LOG_LEVEL=debug` (search the log for "apps").

To update: the server (pull the new image) and the iPhone and Android apps.

## 0.5.11 (2026-11-29)

**Changed**
- **Album pages show no picture beside the songs**, the ones not here yet included: the number,
  then the title, all lined up.

To update: the server (pull the new image). The apps need nothing new.

## 0.5.10 (2026-11-29)

**Changed**
- **Artist pages open on the artist's picture**, across the top of the page, with their name on the
  left over its foot (instead of a small round picture).

To update: the server (pull the new image). The apps need nothing new.

## 0.5.9 (2026-11-28)

**New**
- **Update Tuna by itself** (Settings, in the Mac and Windows apps): new versions download in the
  background and go in when you quit Tuna, so nothing stops.
- **Storage, for admins** (Settings): how full the music's disk is, the biggest albums, and those
  here a month or more that nobody has played; an album's files can go (through Lidarr, into its
  recycle bin if it has one), and Lidarr can get them again anytime.

**Changed**
- **Albums partly here open whole at once:** each album's songs (Lidarr's or MusicBrainz's) are kept
  on the server and looked up ahead for the albums of songs Tuna got one by one, so the songs that
  aren't here come with the ones that are, instead of a moment later.
- **The player opens whole:** the cover, the song's name and its waveform show together; the playing
  song's are made ready as it starts.
- **Top songs' picture:** a school of fish circling the gold one, the year beneath.
- **Weekly picks** in Settings: the albums picked lately have their own heading, under "Albums a week".

**Fixed**
- **Wrong song brought the same wrong one again:** a song named as its artist ("BATTISTA" by
  BATTISTA) matched every file of theirs; now the title has to be there besides the artist's name.
  Copies as long as the wrong one are passed over, and the right song's length is looked up first.
- **The tunnel away from home after the app was out of sight:** on the iPhone it keeps going for a
  quick look at another app, and after longer its connections are made again where they were (no
  reconnecting); on Android, a tunnel the system ended in the background starts again where it was.

To update: the server (pull the new image) and the apps (automatic updates and the tunnel are in them).

## 0.5.8 (2026-11-28)

**New**
- **Top songs of each year**, with their own picture (the fish, crowned, and the year): Spotify's
  "Your Top Songs" brought over are each year's list (their missing songs still to get), and years
  with plays enough get Tuna's own, from what you played most. In their own row on Home, apart from
  the playlists.
- **Pictures:** a playlist's (its ⋯ menu, for its owner), an album's (its ⋯ menu, or pressing an
  empty cover), a song's own (its ⋯ menu; its album keeps its cover). Square pictures only.
- **Wrong song** (a song's ⋯ menu): another copy from Soulseek, never the one it came from, takes
  its file's place, so it stays in playlists and likes. Only a copy of the same kind (FLAC for FLAC).

**Changed**
- **One click plays a song** (no more double click).
- **Liked songs comes first among your playlists on Home.**
- **Long lists open at once:** only the songs near the screen are drawn (a Liked songs of
  thousands drew them all, slowly on phones), and its scrollbar drags evenly.
- **The apps keep pages on the device** without the size limit that kept a big library from being
  kept at all, and fetch your playlists ahead in quiet moments (never while a song starts). A
  browser keeps nothing.
- **Lyrics:** LRCLIB's synced lyrics, found for the song's own length, come before the ones in the
  file (copies from Soulseek often carry another version's, a verse off).

**Fixed**
- The fish's tail was cut off on the WireGuard screen (iPhone and Mac).
- Phones: the scroll handle of a long list follows the finger instead of trailing behind.

To update: the server (pull the new image) and the apps (the WireGuard screen is in them).

## 0.5.7 (2026-11-27)

**New**
- **A cover for an album that has none:** on the album's page, press the empty cover and choose a
  square picture. It goes beside the album's songs as `cover.jpg`, where Navidrome (and every app)
  takes it from.

**Fixed**
- **Songs Lidarr took in where Tuna had put them** (scanning an artist's folder, Lidarr finds the songs
  Tuna filed there itself) stayed in Tuna's folders, named and tagged as Tuna had them, without their
  album's cover. Now Tuna has Lidarr move them into its album's folder and tag them as everything
  else, so the cover comes too, and Tuna's folder goes. Press Look again once to do it now (else
  within a day).

To update: the server (pull the new image). The apps need nothing new.

## 0.5.6 (2026-11-27)

**Changed**
- **Album pages show all their songs at once**, the ones that aren't here yet among them, instead of
  yours first and the rest a moment later. An album starts loading when you point at or touch it, so
  it's usually there as you open it. If finding the missing songs takes long, yours show after a
  couple of seconds and the rest join them.

**Fixed**
- **Songs Tuna filed itself stayed "on no album Lidarr has"** when Lidarr has their album from
  another source (Deezer, Discogs, through Tubifarry's MetaMix): Tuna only matched albums by their
  MusicBrainz id. Now also by name, among the artist's albums in Lidarr. Press Look again once after
  updating to check them all now (else each is checked within a day).
- **Covers from Soulseek of another album:** a copy ripped from a compilation brought the
  compilation's cover with it. Now a copy keeps its cover only if it comes from the album asked for
  (its album tag says so, else the folder it was in). Songs Tuna filed before are checked once.

To update: the server (pull the new image). The apps need nothing new.

## 0.5.5 (2026-11-27)

**Fixed**
- **"Lidarr doesn't know this artist"** for artists Lidarr knows from Deezer (or Discogs): since
  0.5.3 Tuna looked them up by name, which Lidarr's search doesn't always answer. Now as their source
  asks ("deezer:…"), then by name, and failing both, added by their id for Lidarr to fill in.
- **Titles with "(con …)", "(featuring …)" or "(w/ …)"** (since 0.5.4, words in brackets count):
  those are other artists, not part of the title.
- **Copies were passed over for a word inside another** ("Oliver" has "live" in it): the words that
  mark another version count only whole. More of them: extended, club mix, dub mix, acoustic,
  unplugged, VIP, rework, bootleg, mashup, nightcore.
- **Artists written without spaces** in a copy's path ("SeeMaw" for See Maw) count.
- **Handing songs to Lidarr** runs once at a time (Look again pressed twice started two, and
  MusicBrainz said it was busy); what couldn't be checked is tried again within the hour, and the log
  says in one line how many were and how many are still on no album Lidarr has.

To update: the server (pull the new image). The apps need nothing new.

## 0.5.4 (2026-11-27)

**Changed**
- **Look again and Get the missing songs show how it's going:** while they work, a wheel turns and
  they say how many are still to go ("Getting them · 10 to go"). Pressed again, they stop: songs
  already downloading finish, the rest aren't looked for. Each song's dot shows at once.

**Fixed**
- **Songs Soulseek had that Tuna passed over:**
  - "Song - Original" (and "- Bonus Track") was looked for with "Original" in it; now as "Song".
  - What's in brackets in a file's name counts: "Love Is the Message (Live at Abbey Road Studios)"
    and "Baiana (Cosme Martin & Christian Vila Remix)" were taken for the plain songs and passed over.
  - "&" may be written "and", a comma or nothing: small words like these no longer have to match.
  - Long searches can come back empty: Tuna also searches the artist and the title's main part.
- A song not live or instrumental no longer takes a copy whose name says "(Live)" or
  "(Instrumental)" in brackets.

To update: the server (pull the new image). The apps need nothing new.

## 0.5.3 (2026-11-27)

**New**
- **Albums show all their songs:** an album you have only some songs of shows the rest too, greyed
  where they belong, each with Get, and **Get the missing songs** for all of them. It says whether
  it's an album, an EP or a single as its sources do (not guessed from how many songs are here).
- **Songs Tuna filed itself go to Lidarr once it knows their album** (after you turn on Deezer in
  Lidarr, or singles and EPs): Lidarr files them into the album with its names, and its cover if it
  writes covers (Settings → Metadata → Kodi/Emby → Album Images). Every few hours, and right away
  with **Look again**.

**Changed**
- **Any source Lidarr knows albums from** (Deezer, Discogs… through Tubifarry's MetaMix) works in
  Tuna the same way: Tuna asks Lidarr for the artist and the cover rather than each source.

**Fixed**
- **Songs that had arrived still showed as not here** in playlists when the library names them a
  little differently: now the same artist's song with nearly the same title counts.

To update: the server (pull the new image). The apps need nothing new.

## 0.5.2 (2026-11-27)

**Changed**
- **Songs that aren't on an album Lidarr has** (singles and EPs its metadata profile leaves out, songs
  MusicBrainz doesn't know) are now got from Soulseek all the same, and go straight into the music
  folder, named and tagged as the playlist has them. Before, Tuna gave up on them without looking.
  This needs slskd's downloads folder inside the data folder Tuna has (the log says if it isn't).
- **One more search on Soulseek:** the song's title alone, as people search (a copy still needs the
  artist in its path).

**Fixed**
- **Long playlists scrolled slowly** (a big Liked songs with many songs not here yet): songs off
  screen are no longer laid out or drawn until they come near, songs not here yet are dimmed in a
  way that's quicker to draw, and only the song playing hears about play and pause.
- **The fish's tail was cut** in the opening away from home (iPhone and Mac): as it swung, its
  rounded edge was clipped. It now swings about its tip.

To update: the server (pull the new image), and the apps for the tail.

## 0.5.1 (2026-11-27)

**Fixed**
- **The apps used a lot of energy on playlists with songs on their way:** each of those songs asked
  the server where it was at by itself, every five seconds, for the whole list of what's on its way
  (on a playlist with 77 songs waiting, over 200 requests in 15 seconds, and every one of them
  spinning). Now one small look every five seconds covers every song on screen, and only what's
  moving is sent. Songs far down a long list now update too.

**Changed**
- **A dot instead of a spinning circle:** faint and still while a song waits its turn, glowing while
  it's looked for (a few at a time), then a little circle that fills up as it downloads. The button
  lines up with the ⋯ of the songs around it.

To update: the server (pull the new image). The apps need nothing new.

## 0.5.0 (2026-11-27)

**New**
- **Import your own files:** a song Get couldn't find, an album, or anything you have. On a song or
  album that wasn't found, its button now offers **Look again** or **Import files**; Your library
  has **Import files** for anything. Choose the files (on a computer, a whole folder) and a cover if
  you like (a folder's cover.jpg is used by itself). The files are sent, then shown with their names
  filled in, from the song or album asked for, what MusicBrainz knows (titles, track numbers, year)
  and their tags, for you to change: artist, album, year, and each song's number, title and artist.
  Then Lidarr files them into the album when it knows it, or Tuna puts them straight into the music
  folder. Files that don't play are turned away, and so are songs whose length is more than 10
  seconds off the album's, or that are in the library already, each with why.
- **Songs Soulseek seems not to have are looked for again in other ways:** some names (Kanye West's,
  for one) get no answer at all on Soulseek, so when the first search finds nothing that fits, Tuna
  searches by the title and the album, then by the title and one word of the artist's name.

**Changed**
- **Playlists show where each missing song is at:** the + with its circle going round while it's
  looked for, then a quiet + when it wasn't found.
- **The log says why a song wasn't found on Soulseek:** how many people answered and why none fit
  (without the title, without the artist, the wrong length).

**Fixed**
- Missing songs in playlists always showed **Get**, even while being looked for or after they
  weren't found.

To update: the server (pull the new image), and in Tuna's stack add the data folder as Lidarr has it,
`- ${DATA_BASE_PATH}:/data`, to its volumes (Importing files needs it; Settings → Connections says if
Tuna can't reach Lidarr's music folder). The apps: on a Mac a whole folder can be chosen, on Android
several files at once.

## 0.4.13 (2026-11-27)

**New**
- **Away from home, a new opening:** the tunnel hangs above the logo, the line running up into it.
  Once connected the fish bites, the logo is reeled up into the tunnel, the tunnel comes down below
  it, and the logo rises out of its top into place.

**Changed**
- **The next song is ready before it plays:** its cover, colours, waveform and lyrics are fetched
  while the song before plays, so the pill and Now Playing change all at once. Covers in lists fade
  in as they arrive.
- **Now Playing:** when there's no room for the device's name beside the whole sound quality, the
  device shows as its icon (its menu has the name).

**Fixed**
- **The apps used a lot of power while playing:** Now Playing's waveform was drawn 60 times a second
  (on a Mac, about a third of a core); now only when it changes. Fresh catch's cover moves for a
  while when it comes on screen, then rests.
- **"On its way"** counted songs as albums ("2638 more albums to ask for"); it now says how many
  songs and how many albums.
- **Phones:** long playlists showed two scroll bars.

To update: the server (pull the new image) and the apps (the new opening away from home).

## 0.4.12 (2026-11-27)

**Fixed**
- **Songs said "nobody on Soulseek has it" when plenty of people did** (Ultralight Beam, say). slskd
  says a search is done a moment before it has saved what came back, longer on a Raspberry Pi, and
  Tuna read it too soon. It now waits until everything is there.
- **Songs with several artists from Exportify** ("Kanye West, Chance the Rapper, …") were searched
  with all of them at once, and Soulseek found nothing. Now with the main artist.

**New**
- **Albums Lidarr knows from Deezer** (Tubifarry's Deezer metadata source, if you turn it on) can be
  got too, with their covers; MusicBrainz's version is still used when both have an album. Without
  it, nothing changes.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.11 (2026-11-27)

**Changed**
- **Songs found by their code.** Playlists brought in from Exportify carry each song's ISRC, and Tuna
  now looks songs and albums up by it first, so they're found whatever Spotify calls them. Spotify's
  own data export has no codes: bring playlists in again from Exportify, then Look again.
- **Names that differ a little still match:** spacing, punctuation, accents or a letter here and there
  ("De I Cani" is "dei cani"); a soundtrack is found under its composer; and an album the search
  doesn't find is looked for among the artist's own albums.
- **Soulseek:** when MusicBrainz names a song or its artist differently from Spotify, Tuna searches
  for both.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.10 (2026-11-26)

**Fixed**
- **Famous songs weren't found.** Tuna read only MusicBrainz's first 10 matches for a song, and for a
  famous one those are mostly compilations, live albums and DJ mixes, so it said "not in
  MusicBrainz". It now reads up to 300, until it finds the song on an album. A song a playlist lists
  on a greatest hits now comes from the album it's on (Lidarr doesn't keep greatest hits).
- **Automatic played Original on mobile data** on the iPhone, after the app came back from the
  background or when you left Wi-Fi with the screen off. The iPhone app now follows the network
  itself, and the page asks again as soon as it's opened.
- **Lyrics:** going back to a song showed its lyrics from where the other song had been; they now
  start at the top. They also keep time between the apps' once-a-second updates, and the next song's
  lyrics are ready before you skip.
- The sound quality badge in Now Playing stays on one line.

**New**
- **Settings → Couldn't find** (admins): how many songs and albums people asked for weren't found,
  and Look again, which looks for all of them once more.

To update: the server (pull the new image) and the iPhone app; the other apps don't need updating.

## 0.4.9 (2026-11-26)

**Fixed**
- **Songs got stuck.** When Lidarr couldn't look up a few songs ("Invalid response received from
  LidarrAPI"), Tuna tried those same songs every 10 seconds and never got to the rest of the list.
  Now such a song is looked up through MusicBrainz instead; if that fails too, it's tried again in 1,
  5 and 30 minutes and then shown as not found, and the songs behind it carry on.
- **Soulseek:** copies Tuna gave up on no longer stay in slskd's list as "Completed, Cancelled" (and
  ones earlier versions left there are cleared).

**Changed**
- **Soulseek:** someone who refuses to send a song isn't asked again for an hour, for any song, and
  Tuna asks each person for one song at a time when someone else has it too. Refusals no longer use
  up a song's tries, and the log says why each one came.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.8 (2026-11-26)

**Changed**
- **Covers show at once.** Every album's cover is made ready ahead, a minute after Tuna starts and
  then every 6 hours for new albums, so the first time a page shows them they no longer come in one
  by one. Browsers and the apps now keep covers for good instead of a week.
- **Pages open at once.** Each device keeps what Home, the library, playlists and the last albums and
  artists showed, for the person signed in, and opens on that while the server answers. Signing out
  removes it.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.7 (2026-11-26)

**New**
- **Songs from Soulseek** (Settings → Connections, under slskd): which copies of a song Tuna gets.
  **Lossless, CD quality** (the default now), **Lossless, hi-res too**, or **MP3 320**. Until now it
  took any lossless copy, so hi-res files of 100 MB or more a song came in. When nobody has the kind
  chosen, the nearest one comes instead.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.6 (2026-11-26)

**New**
- **Music on another of your devices** shows in the normal player, glowing, instead of a bar: play,
  pause, skip, seek and the heart act on that device, and the line along the player follows the
  song. Now Playing says where it's playing, has **Play here**, and shows what's next there.

**Fixed**
- **Single songs from Soulseek:** a song could be given up on just as it finished downloading
  ("Lidarr can't see slskd's downloads"), because Tuna took it off slskd's list a moment before slskd
  moved the file into its downloads folder. Tuna now waits until the file is there and Lidarr has
  filed it. Copies that fail or are refused no longer pile up in slskd's list.
- **Play here** after a seek on the other device carries on from where the song was, not from before
  the seek.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.5 (2026-11-26)

**New**
- **Away from home on iPhone and iPad**, as in the Android, Mac and Windows apps: Tuna reaches your
  server through WireGuard, built in and used only by Tuna, with no VPN to switch on. Set it up in
  Settings → **Away from home** with the device's WireGuard `.conf` file. Needs iOS 17 or later.
  - Pages, songs, the songs kept ahead and downloads all go through it. Away from home, downloads
    carry on while Tuna is running (playing music keeps it running).
  - Installing with Xcode now also needs Go (`brew install go`).

**Fixed**
- **Away from home:** the WireGuard `.conf` file couldn't be chosen on iPhone and iPad (it was
  greyed out). Any file can be chosen now, and Tuna says if it isn't a WireGuard file.

To update: the server (pull the new image) and the iPhone app.

## 0.4.4 (2026-11-26)

**Fixed**
- **Get all** after bringing in several files from Spotify at once (Exportify's CSV files) asked for
  only the 50 most played albums. It now asks for every missing song, each once, however many
  playlists it's in, and the count of songs not in the library no longer counts them twice.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.3 (2026-11-26)

**New**
- **Fresh catch has its own cover**: a school of fish swimming through space into a glowing nebula,
  on Home and on its page.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.2 (2026-11-26)

**New**
- **Your devices, in sync** (as Spotify Connect): every Tuna you have open on your account (phone,
  computer, browser) sees what the others are playing.
  - While music plays on another one, a bar shows where and what, with pause and Play here.
  - The button by the sound quality in Now Playing lists your devices: pick one and the music moves
    there, carrying on where it was. Starting music on one pauses the others.
- **Autoplay**: when an album, a playlist or a radio is about to end, songs like the last few carry
  on, with a new song of the week now and then. On by default; each device can turn it off in
  Settings → Listening.

**Changed**
- **Fresh catch** is the week's new songs only (30 a week for each person by default; an admin can
  change it). What's in the library but not played yet has its own mix, **Not played yet**.
- **Song radio** is mostly new songs: it asks for songs like the one it started from as it plays,
  keeping six ready ahead, with songs from the library in between until they're here.
- Radios are 50 songs, as Spotify's (Autoplay carries on after).
- Fresh catch's page is called Fresh catch (it said "Mix").

To update: the server (pull the new image); the apps don't need updating.

## 0.4.1 (2026-11-26)

**Changed**
- **Loading**: while a page loads, the fish nibbles at the hook, as in the opening animation,
  instead of swimming.

To update: the server (pull the new image); the apps don't need updating.

## 0.4.0 (2026-11-26)

**New**
- **Single songs**: with slskd connected (Settings → Connections), Tuna gets one song instead of its
  whole album. slskd finds it on Soulseek and downloads just that file, and Lidarr files it into
  its album and keeps track of it like everything else (the album stays unwatched).
  - Greyed songs in playlists and Liked songs, songs in search and each song on an album page have
    their own small Get; once the song is here, it turns into the round arrow that keeps it on the
    device (in the apps).
  - Get the missing songs and Get all ask for the songs themselves, most played first, four at a
    time. Without slskd, their albums, as before.
- **Songs you don't have, in search**: after the library's songs, songs from all music, each with Get.
- **New songs every Monday**: each person gets songs they don't have (ListenBrainz's suggestions and
  songs like the ones they play most), first in their Fresh catch, which is Home's big card while
  there are some. Songs nobody likes or adds to a playlist go the next week. An admin sets how many
  in Settings → Weekly picks.
- **Song radio finds new songs**: a few songs like it that aren't here join it as they arrive.

**Changed**
- **iPhone**: tapping a text box no longer zooms the page in (which pushed the tabs off the
  screen), and text on phones is sized as in Netfish.
- **On its way** shows songs too, with their progress; albums taken out of Lidarr leave it.
- The opening animation always ends on the logo, and the empty-list fish shows on coloured
  backgrounds.

To update: the server (pull the new image); the apps don't need updating. For single songs, add
slskd's address and API key in Settings → Connections; its downloads folder has to be visible to
Lidarr (docs/install/server.md).

## 0.3.1 (2026-11-26)

**New**
- **When songs went in**: drag a playlist's scrollbar (on phones, the handle that shows at the edge
  while it scrolls) and the month each song went in shows beside it. Playlists from Spotify keep
  Spotify's dates; likes from Spotify's library file have none.
- **The equalizer is a curve**: drag its points up or down, or pick a preset.
- **Get all can be stopped**: On its way shows how many albums are still to ask for, with Stop.

**Changed**
- **Loading**: the fish nibbles at the hook while Tuna starts, and bites once it's ready.
- **Get all** asks for a few albums at a time (five on their way at once, the next as one arrives),
  and carries on after a restart.
- **On its way**: albums that arrived show until your next visit.
- **Settings**: Language has its own section; Download quality sits with Sound quality and the
  equalizer.

**Fixed**
- Albums by several artists in Spotify's files ("Gorillaz;Black Thought") weren't found.
- Albums looked up while Lidarr or MusicBrainz was too busy to answer were called missing; they're
  looked up again later, and Couldn't find has Try again.

To update: the server (pull the new image) and the apps (the loading animation is in them).

## 0.3.0 (2026-11-26)

**New**
- **Equalizer**: six bands and presets (bass boost, vocals, rock, small speakers…), in the player's
  menu and in Settings. It's kept on each device, for every song, in the iPhone, Mac and Android
  apps and in a browser. Not on Windows yet, and not while casting. On iPhone and Mac, songs have
  a short pause between them while it's on.
- **Download quality**: Normal, High or Original for the songs you download on a device, in
  Settings. High is the default (about 8 MB a song instead of 30 MB in FLAC).
- **Get the missing songs**: on your playlists from Spotify and on Liked songs, one button asks for
  every album that's missing, in the playlist's order.
- **Couldn't find**: On its way lists the albums Tuna couldn't find when asked for them by name.

**Changed**
- **Liked songs from Spotify** are all there, in Spotify's order: songs not in the library yet show
  greyed where they belong and are liked by themselves as they arrive. Likes made in Tuna come first.
- **Get all** asks for every missing album (it stopped at 100), most played first, a few seconds
  apart so Lidarr and the indexers aren't flooded.
- Albums are found through Lidarr first, and without Spotify's extras: "Currents (Deluxe Edition)"
  or "Currents - Single" is looked for as "Currents".
- **The apps play ahead** five songs, on Wi-Fi and mobile data alike, in the sound quality you
  chose: when it changes, the songs kept ahead are fetched again.

**Fixed**
- Liked songs from Spotify showed only the songs already in the library.
- Some songs from Spotify playlists were never asked for (album names like "… (Deluxe Edition)").

To update: the server (pull the new image) and the apps.

## 0.2.0 (2026-11-26)

The first release on GitHub, with everything in 0.1.0 below.

**New**
- **Swipe on a song** (phones): right to add it to the queue, left to like it; hold for its menu.
- **The queue**: drag songs into a new order, swipe one away, or clear what's coming up.
- **Sleep timer**: stop after 15, 30, 45 or 60 minutes, or at the end of the song. The apps keep it
  themselves, so it works with the screen off.
- **The apps play ahead**: the next songs of the queue are kept on the device, so music carries on
  through a dropped connection or a switch to the tunnel; songs follow each other without a gap.
- **Blends**: one mix of what two people in the household play, on Home.
- **Your year in music**: on your profile, the year so far in a few cards, ending with your top songs.
- **Search**: recent searches, and only songs, artists, albums or playlists. What's in the library
  and what Lidarr can get show together in the same rows.
- **Albums you don't have** open a page with their songs and Get.
- **Playlists from Spotify** are there straight away: songs not in the library yet show greyed where
  they belong, and go in by themselves as they arrive. What you change in them stays.
- **Casting**: Chromecast from the Android app and from Chrome; AirPlay on iPhone and Mac.
- **Android Auto**: your mixes, playlists, liked songs and downloads in the car. Apps not from the
  Play Store show up there once Android Auto's developer settings allow unknown sources.
- **On its way** shows how many albums are coming, in the sidebar and on Home (phones).
- **Loading** shows the note-fish swimming, as Netfish's fish does.

**Changed**
- Search finds music through Lidarr (MusicBrainz only if Lidarr can't), and retries MusicBrainz when
  it's busy.
- New albums are in the library about a minute after Lidarr files them: Tuna asks Navidrome to scan.
- "On its way" has its own icon (the round arrow is for downloads on the device).

**Fixed**
- Search with an empty library ("Library not found or empty" from Navidrome).
- Search said nothing when it couldn't search beyond the library; now it says so and the log says why.

To update: the server (pull the new image) and the apps.

## 0.1.0 (2026-11-24)

The first version.

- **Home**: "Good evening" with your name and your profile at the top; recently
  played, Daily Mixes, Fresh catch (thirty songs new to you, every Monday) and a liked-songs mix,
  new in the library, on repeat, your playlists and artists, and Discover (ListenBrainz) with Get.
- **Your profile**: listening time, plays, top artists, songs and albums for the week, month, year
  or all time, and your listening history, from every play Tuna counts.
- **Search** your library, then everything that exists (MusicBrainz), with Get for what you don't have.
- **Get**: Lidarr finds and downloads an album; "On its way" shows how far it is. After a Spotify
  import, Get all asks for the missing albums at once, most played first.
- **Weekly picks** (admins choose how many albums a week): albums the household played elsewhere
  (ListenBrainz, Last.fm), new releases by the artists they play most, ListenBrainz suggestions and
  more by artists they play a lot, all through Get. Settings shows how much of what the household
  played in the last 30 days is in the library.
- **Play together**: from the player's menu, a room with what's playing; others join with its link
  or from Home, and anyone can play, pause, skip or seek for everyone, as Netfish's watch together.
- **Downloads** (the apps): albums, playlists, Liked songs and songs kept on the device and played
  from it, with a page of what's downloaded when the server can't be reached.
- **Albums, artists and playlists**: popular songs, every album, what you're missing, similar artists,
  liking, following, playlists you can make and change.
- **The look**: your playlists in a sidebar, and the player as a glass pill floating over the music in the colour of what's playing; Home opens with today's mix.
- **The player**: queue, shuffle, repeat, radio from any song, album or artist, synced lyrics
  (from the file or LRCLIB), and Now Playing with the song's waveform as its seek bar.
- **Sound quality**: Automatic, Low, Normal, High or Original, from the player or Settings.
- **Settings**, laid out as Netfish's: bring your playlists, liked songs, saved albums, followed
  artists and listening history over from Spotify (its "Download your data" ZIP, or Exportify's CSV
  files); ListenBrainz and Last.fm; away from home through WireGuard (the apps, as in Netfish);
  connections, the household's accounts, and measuring waveforms overnight.
- **Apps**: Mac, Windows, iPhone and iPad, Android (phones, tablets, Android TV, Fire TV) and Samsung TVs.
- **Starting**: the apps' loading page and the opening animation carry on into each other, as in
  Netfish, through the WireGuard tunnel too.
- **Phones**: Now Playing with the lyrics (or queue) on a card in the cover's colour, the controls kept
  above it, closed by pulling it down; the lock screen's player (with a heart on Android); and where it plays (AirPods,
  Bluetooth, AirPlay, a car), with the system's list of speakers and headphones a tap away.
- English and Italian.

To update: this is the first version. Install the server (README) and the apps you want.
