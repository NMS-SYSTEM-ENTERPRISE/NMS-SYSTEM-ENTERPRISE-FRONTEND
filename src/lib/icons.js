// Gives the app its own icons, so <Icon> does not ask the public Iconify server for them.
// icons.json is made by scripts/build-icons.mjs
import collections from '@/assets/icons/icons.json';
import { addCollection } from '@iconify/react';

collections.forEach((collection) => addCollection(collection));
