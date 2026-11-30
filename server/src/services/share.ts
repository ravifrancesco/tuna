import type { SubsonicAuth } from '../clients/navidrome';
import { subsonic, type Child } from '../clients/navidrome';
import { deezerTrack } from '../clients/public';
import { settle } from '../lib/async';

/**
 * A song's link for anyone, on the server or not: song.link's page for it, which opens it in whatever
 * they use (Spotify, Apple Music, YouTube…), found through Deezer; else a search for it on YouTube.
 */
export async function shareLink(auth: SubsonicAuth, id: string): Promise<{ text: string; url: string }> {
  const { song } = await subsonic<{ song: Child }>(auth, 'getSong', { id });
  const artist = song.artist ?? '';
  const deezer = await settle(deezerTrack({ artist, title: song.title, isrc: song.isrc?.[0], duration: song.duration }), undefined);
  const url = deezer ? `https://song.link/d/${deezer}` : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${artist} ${song.title}`)}`;
  return { text: artist ? `${song.title} – ${artist}` : song.title, url };
}
