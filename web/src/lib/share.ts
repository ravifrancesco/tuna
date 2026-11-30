import type { Track } from '@tuna/shared';
import { api, ApiError } from '../api';
import { toast } from '../components/ui';
import { t } from '../i18n';
import { app } from './native';

/**
 * A link sent on: in the apps, the phone's share sheet (computers copy it); in a browser, its own
 * share sheet, else copied. Over http the page can do neither itself, so the apps do it.
 */
export async function shareLink(s: { title?: string; text?: string; url: string }) {
  if (app.share) {
    if ((await app.share(s).catch(() => undefined)) === 'copied') toast(t('Link copied'));
    return;
  }
  if (navigator.share) return void navigator.share(s).catch(() => {});
  if (await copy(s.text ? `${s.text} ${s.url}` : s.url)) toast(t('Link copied'));
  else prompt(t('The link'), s.url);
}

/** A song's link (its song.link page), for anyone. */
export async function shareSong(track: Track) {
  try {
    const { text, url } = await api.shareLink(track.id);
    await shareLink({ text, url });
  } catch (err) {
    toast(err instanceof ApiError ? err.message : String(err));
  }
}

async function copy(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* the old way, below */
  }
  const box = document.createElement('textarea');
  box.value = text;
  box.setAttribute('readonly', '');
  box.style.cssText = 'position:fixed;opacity:0';
  document.body.append(box);
  box.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    box.remove();
  }
}
