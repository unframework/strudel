import plexMono500 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2';
import { loadFont } from '@remotion/fonts';

export const PLEX_MONO = 'IBM Plex Mono';

loadFont({ family: PLEX_MONO, url: plexMono500, weight: '500' });
