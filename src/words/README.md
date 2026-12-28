# Word lists for Glyph

Five-letter words, one per line. `*.answers.txt` are the words to guess, picked by hand. `*.guesses.txt` are all accepted guesses, made by `node tools/make-words.js <sources>`; Romanian guesses are stored without diacritics. Slurs are left out of both, names and vulgar words out of the answers.

The order of the answers does not matter to the script, but the daily word depends on the list: once the game is live, changing the answers changes the coming daily words.

## Sources
| File | Used for | Licence |
| --- | --- | --- |
| `enable1.txt`, github.com/dolph/dictionary | English guesses | ENABLE word list, public domain |
| `en_US.dic`, `en_US.aff` (2020.12.07), github.com/LibreOffice/dictionaries, folder `en` | English answers and guesses | SCOWL, notice below |
| `ro_RO.dic`, `ro_RO.aff`, github.com/LibreOffice/dictionaries, folder `ro` | Romanian answers and guesses | GPL 2.0 / LGPL 2.1 / MPL 1.1, used here under MPL 1.1 |
| `en_50k.txt`, `ro_50k.txt`, `ro_full.txt` (2018), github.com/hermitdave/FrequencyWords | Only to find common words while picking answers; no counts are included | CC BY-SA 4.0, from OpenSubtitles 2018 (opus.nlpl.eu) |

`ro.answers.txt` and `ro.guesses.txt` are made from the Romanian Hunspell dictionary, Copyright (C) 2005-2009 Rospell Team, and stay under the MPL 1.1 (mozilla.org/MPL/1.1). Changes: only five-letter forms, endings written out, diacritics removed in the guesses.

SCOWL notice: Copyright 2000-2018 by Kevin Atkinson. Permission to use, copy, modify, distribute and sell these word lists, the associated scripts, the output created from the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright notice appears in all copies and that both that copyright notice and this permission notice appear in supporting documentation. Kevin Atkinson makes no representations about the suitability of this array for any purpose. It is provided "as is" without express or implied warranty.
