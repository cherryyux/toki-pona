# toki-pona

learn Toki Pona

## Flashcards — `cherryyux.github.io/toki-pona/`

The original flashcard site (`index.html`): your own deck of words, sentences and grammar in Supabase, with accounts.

## Learning app — `cherryyux.github.io/toki-pona/app/`

A separate app in `app/`, installable on the phone:

- **book** — *Toki Pona: The Language of Good* by Sonja Lang (first English edition, 2014), all 19 lessons word for word, with the book's exercises and answers, the phrase book and the official dictionary. The author dedicated this edition to the public domain in April 2026.
- **lessons** — short lessons written for this app, one per book lesson, each ending with practice.
- **cards** — spaced-repetition flashcards for the book's 120 words. Words unlock as you finish lessons.
- **dictionary** — the book's official dictionary with sitelen pona glyphs.

Plain HTML/CSS/JS, no build step. Progress is saved in the browser (localStorage). Works offline once installed.

`app/data/pu.json` and `app/glyphs/` were generated from the book PDF with `tools/convert_pu.py`.
