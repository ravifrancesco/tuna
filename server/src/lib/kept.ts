import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { writeJson } from './storage';

/**
 * Answers from outside (MusicBrainz, Last.fm) kept on disk: given at once, and looked up again in the
 * background once older than `fresh(value)` ms. Pages that ask them open quickly, even on a Raspberry Pi.
 */
export function keptAnswers<T>(name: string, fresh: (value: T) => number) {
  const file = () => path.join(config.dataDir, 'cache', `${name}.json`);
  let all: Record<string, { at: number; value: T }> | undefined;
  const load = () => {
    if (!all) {
      try {
        all = JSON.parse(fs.readFileSync(file(), 'utf8')) as typeof all;
      } catch {
        all = {};
      }
    }
    return all!;
  };
  let timer: NodeJS.Timeout | undefined;
  const save = () =>
    void (timer ??= setTimeout(() => {
      timer = undefined;
      try {
        writeJson(file(), load());
      } catch {
        /* a cache only */
      }
    }, 2000));
  const busy = new Map<string, Promise<T>>();
  return (key: string, fetch: () => Promise<T>): Promise<T> => {
    const hit = load()[key];
    const look = () => {
      let p = busy.get(key);
      if (!p) {
        p = fetch()
          .then((value) => {
            load()[key] = { at: Date.now(), value };
            save();
            return value;
          })
          .finally(() => busy.delete(key));
        busy.set(key, p);
      }
      return p;
    };
    if (!hit) return look();
    if (Date.now() - hit.at > fresh(hit.value)) void look().catch(() => undefined);
    return Promise.resolve(hit.value);
  };
}
