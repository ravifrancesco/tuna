import { t } from '../i18n';
import { toast } from '../components/ui';

/** A picture's width and height, as the browser reads it (undefined: not a picture). */
const pictureSize = (file: Blob) =>
  new Promise<{ width: number; height: number } | undefined>((done) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => (done({ width: img.naturalWidth, height: img.naturalHeight }), URL.revokeObjectURL(url));
    img.onerror = () => (done(undefined), URL.revokeObjectURL(url));
    img.src = url;
  });

/** A square picture the person chooses from their files or photos: undefined if they don't, or it isn't one (they're told). */
export function chooseSquarePicture(): Promise<File | undefined> {
  return new Promise((done) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.style.display = 'none';
    document.body.append(input);
    const finish = (file?: File) => (input.remove(), done(file));
    input.addEventListener('cancel', () => finish());
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return finish();
      const size = await pictureSize(file);
      if (!size) return (toast(t("That isn't a picture")), finish());
      if (Math.abs(size.width - size.height) > Math.max(size.width, size.height) * 0.01) return (toast(t('The picture has to be square')), finish());
      finish(file);
    });
    input.click();
  });
}
