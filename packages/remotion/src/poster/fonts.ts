import plexMono300Italic from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-300-italic.woff2';
import plexMono500 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2';
import { loadFont } from '@remotion/fonts';

export const PLEX_MONO = 'IBM Plex Mono';

loadFont({ family: PLEX_MONO, url: plexMono500, weight: '500' });
loadFont({ family: PLEX_MONO, url: plexMono300Italic, weight: '300', style: 'italic' });
