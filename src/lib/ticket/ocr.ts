import { Platform } from 'react-native';

/** Why text could not be read from a picture. */
export class OcrUnavailableError extends Error {}

/** Browser: Tesseract runs in the page, so the picture never leaves the device. Its English word list is fetched once on first use. */
async function recognizeInBrowser(uri: string, sparse: boolean): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    // Sparse mode finds separate bits of text, such as a bold title beside a poster, that normal page reading skips.
    if (sparse) await worker.setParameters({ tessedit_pageseg_mode: '11' as never });
    return (await worker.recognize(uri)).data.text ?? '';
  } finally {
    await worker.terminate();
  }
}

/**
 * Reads the words in a picture. On the phone this is Google ML Kit, which needs the installed app (it is not part of
 * Expo Go). In the browser it is Tesseract.
 */
export async function recognizeText(uri: string, sparse = false): Promise<string> {
  if (Platform.OS === 'web') return recognizeInBrowser(uri, sparse);
  let recognizer: { recognize: (uri: string) => Promise<{ text: string }> };
  try {
    // Loaded on demand so a build without the native module still starts.
    recognizer = (await import('@react-native-ml-kit/text-recognition')).default;
  } catch {
    throw new OcrUnavailableError('native-module');
  }
  try {
    return (await recognizer.recognize(uri)).text ?? '';
  } catch (error) {
    // Expo Go and builds made before the module was added have no native side.
    if (error instanceof Error && /native|null|undefined|not a function|linked/i.test(error.message)) {
      throw new OcrUnavailableError('native-module');
    }
    throw error;
  }
}
