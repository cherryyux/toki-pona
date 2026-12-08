"""Convert 'Toki Pona: The Language of Good' (2014 English edition, public domain
since April 2026) into structured JSON for the app.

Output: pu.json with
  lessons: [{n, title, sections: [{title, nodes}], words, examples, exercises}]
  dictionary: [{word, alt, senses: [{pos, def}]}]
  phrases: [{tp, en}]
  glyphs: {word: filename}
Third-party material (Russ Williams comics, sign-language hand illustrations,
sitelen sitelen calligraphy) is not extracted.
"""
import json, re, sys, html, os
import pymupdf as fitz

PDF = sys.argv[1]
OUT = sys.argv[2]
GLYPH_DIR = sys.argv[3]
doc = fitz.open(PDF)

NBSP = "\xa0"
LIG = {"ﬁ": "fi", "ﬂ": "fl", "ﬀ": "ff", "ﬃ": "ffi", "ﬄ": "ffl"}


def clean(t):
    for k, v in LIG.items():
        t = t.replace(k, v)
    return t.replace(NBSP, " ")


def span_html(s):
    t = html.escape(clean(s["text"]))
    if not t.strip():
        return t
    lead = t[: len(t) - len(t.lstrip())]
    trail = t[len(t.rstrip()):]
    core = t.strip()
    if s["flags"] & 2:
        core = f"<i>{core}</i>"
    elif s["flags"] & 16 and "Nimbus" not in s["font"]:
        core = f"<b>{core}</b>"
    if round(s["size"], 1) == 8.2:
        core = f'<span class="sc">{core}</span>'
    return lead + core + trail


def merge_tags(h):
    # "<i>a</i> <i>b</i>" -> "<i>a b</i>"
    prev = None
    while prev != h:
        prev = h
        h = re.sub(r"</i>(\s*)<i>", r"\1", h)
        h = re.sub(r"</b>(\s*)<b>", r"\1", h)
    return h


# ---------- 1. flatten the PDF into line records ----------
lines = []  # dict(page, block, x, size, bold_heading, text, html, italic_all)
for pn, page in enumerate(doc):
    d = page.get_text("dict")
    for bi, b in enumerate(d["blocks"]):
        if b.get("type") == 1:
            lines.append(dict(page=pn, block=bi, kind="image", bbox=b["bbox"], xref=None))
            continue
        for l in b["lines"]:
            spans = l["spans"]
            text = clean("".join(s["text"] for s in spans))
            h = merge_tags("".join(span_html(s) for s in spans)).strip()
            size = round(max(s["size"] for s in spans), 1)
            heading = None
            if any("NimbusSans-Bold" in s["font"] for s in spans):
                heading = 1 if size >= 18 else 2
            italic_all = all((s["flags"] & 2) or not s["text"].strip() for s in spans) and text.strip() != ""
            lines.append(dict(page=pn, block=bi, kind="text", x=round(l["bbox"][0]), size=size,
                              heading=heading, text=text.strip(), html=h, italic=italic_all))

# images with xrefs, in reading order
img_records = []
for pn, page in enumerate(doc):
    for info in page.get_image_info(xrefs=True):
        img_records.append((pn, info["bbox"], info["xref"]))


# ---------- 2. split into chapters by level-1 headings ----------
chapters = []
cur = None
for ln in lines:
    if ln["kind"] == "text" and ln["heading"] == 1:
        cur = dict(title=ln["text"], lines=[])
        chapters.append(cur)
        continue
    if cur is not None:
        cur["lines"].append(ln)


def col(x):
    return 0 if x < 100 else (1 if x < 195 else 2)


# ---------- 3. generic block -> node conversion ----------
def blocks_of(chlines):
    """group consecutive lines by (page, block)"""
    out = []
    key = None
    for ln in chlines:
        k = (ln["page"], ln["block"])
        if k != key:
            out.append([])
            key = k
        out[-1].append(ln)
    return out


def is_table(bl):
    return any(l["kind"] == "text" and l["x"] >= 100 for l in bl)


def table_rows(bl):
    rows = []
    row = None
    for l in bl:
        if l["kind"] != "text":
            continue
        c = col(l["x"])
        empty = l["text"] == ""
        if c == 0:
            row = {"c": ["", "", ""]}
            rows.append(row)
            if not empty:
                row["c"][0] = l["html"]
            continue
        if row is None or (c == 1 and (row["c"][1] or row["c"][2]) and not empty):
            row = {"c": ["", "", ""]}
            rows.append(row)
        if empty:
            continue
        row["c"][c] = (row["c"][c] + " " + l["html"]).strip() if row["c"][c] else l["html"]
    rows = [r for r in rows if any(r["c"])]
    return [[merge_tags(c) for c in r["c"]] for r in rows]


NUM_RE = re.compile(r"^(\d+)\.\s*(.*)$")


def numlist_items(bl):
    items = []
    for l in bl:
        if l["kind"] != "text" or l["text"] == "":
            continue
        if 40 <= l["x"] <= 50:
            m = NUM_RE.match(l["text"])
            hm = re.sub(r"^\s*\d+\.\s*", "", l["html"])
            if m:
                items.append({"n": int(m.group(1)), "html": hm, "sub": []})
                continue
        if items:
            if l["x"] >= 52:
                items[-1]["sub"].append(l["html"])
            else:
                items[-1]["html"] += " " + l["html"]
    for it in items:
        it["html"] = merge_tags(it["html"])
    return items


ENDP = tuple(".!?:;)’”")


def convert(chlines):
    """returns list of sections [{title, nodes}] ; nodes: p, ex, list, table, img"""
    sections = [{"title": None, "nodes": []}]
    for bl in blocks_of(chlines):
        first = bl[0]
        nodes = sections[-1]["nodes"]
        if first["kind"] == "image":
            nodes.append({"t": "img", "page": first["page"], "bbox": [round(v) for v in first["bbox"]]})
            continue
        # headings inside a block
        if first["heading"] == 2 and first["x"] < 60:
            sections.append({"title": first["text"], "nodes": []})
            rest = bl[1:]
            if not rest:
                continue
            bl = rest
            first = bl[0]
            nodes = sections[-1]["nodes"]
        texts = [l for l in bl if l["kind"] == "text"]
        if not any(l["text"] for l in texts):
            continue
        if texts[0]["text"] in ("Go to answers.",) or texts[0]["text"].startswith("Back to Lesson"):
            continue
        # continuation of a list across a page break
        if texts[0]["x"] >= 52 and texts[0]["x"] < 100 and nodes and nodes[-1]["t"] == "list":
            cont = [l for l in texts]
            # lines before first numbered line belong to the last item
            i = 0
            while i < len(cont) and not (40 <= cont[i]["x"] <= 50 and NUM_RE.match(cont[i]["text"])):
                if cont[i]["text"]:
                    nodes[-1]["items"][-1]["sub"].append(cont[i]["html"])
                i += 1
            nodes[-1]["items"].extend(numlist_items(cont[i:]))
            continue
        if any(40 <= l["x"] <= 50 and NUM_RE.match(l["text"]) for l in texts) and not is_table(texts):
            items = numlist_items(texts)
            if nodes and nodes[-1]["t"] == "list" and items and items[0]["n"] == nodes[-1]["items"][-1]["n"] + 1 and first["page"] != nodes[-1].get("page"):
                nodes[-1]["items"].extend(items)
            else:
                nodes.append({"t": "list", "items": items, "page": first["page"]})
            continue
        if is_table(texts):
            rows = table_rows(texts)
            # continuation of a table across pages (first line in col 2)
            if nodes and nodes[-1]["t"] == "table" and col(texts[0]["x"]) == 2:
                lead = []
                for l in texts:
                    if col(l["x"]) == 2:
                        lead.append(l["html"])
                    else:
                        break
                nodes[-1]["rows"][-1][2] = merge_tags(nodes[-1]["rows"][-1][2] + " " + " ".join(lead))
                rows = table_rows(texts[len(lead):])
                nodes[-1]["rows"].extend(rows)
            elif nodes and nodes[-1]["t"] == "table" and first["page"] != nodes[-1]["page"] and col(texts[0]["x"]) == 0 and texts[0]["text"] == "":
                nodes[-1]["rows"].extend(rows)
            else:
                nodes.append({"t": "table", "rows": rows, "page": first["page"]})
            continue
        if all(l["x"] >= 34 for l in texts if l["text"]):
            nodes.append({"t": "ex", "lines": [l["html"] for l in texts if l["text"]]})
            continue
        # paragraph(s)
        para = " ".join(l["html"] for l in texts if l["text"])
        para = merge_tags(para)
        if nodes and nodes[-1]["t"] == "p" and first["page"] != nodes[-1]["page"] and not re.sub("<[^>]+>", "", nodes[-1]["html"]).rstrip().endswith(ENDP):
            nodes[-1]["html"] = merge_tags(nodes[-1]["html"] + " " + para)
        else:
            nodes.append({"t": "p", "html": para, "page": first["page"]})
    for s in sections:
        for n in s["nodes"]:
            n.pop("page", None)
    return [s for s in sections if s["nodes"] or s["title"]]


def strip(h):
    return html.unescape(re.sub(r"<[^>]+>", "", h)).strip()


# ---------- 4. lessons ----------
lessons = []
answers = {}
for ch in chapters:
    m = re.match(r"Lesson (\d+): (.*)", ch["title"])
    if m:
        n = int(m.group(1))
        secs = convert(ch["lines"])
        lesson = {"n": n, "title": m.group(2), "sections": secs}
        lessons.append(lesson)
    elif ch["title"] == "Answers":
        secs = convert(ch["lines"])
        for s in secs:
            mm = re.match(r"Lesson (\d+)", s["title"] or "")
            if mm:
                items = [it for nd in s["nodes"] if nd["t"] == "list" for it in nd["items"]]
                answers[int(mm.group(1))] = items

POS_MAP = {"NOUNS": "noun", "NOUN": "noun", "ADJECTIVES": "adjective", "ADJECTIVE": "adjective",
           "VERBS": "verb", "VERB": "verb", "PARTICLES": "particle", "PARTICLE": "particle",
           "PREPOSITIONS": "preposition", "PREPOSITION": "preposition", "PRE-VERBS": "pre-verb",
           "PRE-VERB": "pre-verb", "INTERJECTIONS": "interjection", "INTERJECTION": "interjection",
           "CONJUNCTIONS": "conjunction", "CONJUNCTION": "conjunction", "NUMBERS": "number"}

for L in lessons:
    words, examples, exercises = [], [], []
    for s in L["sections"]:
        if s["title"] == "Words":
            pos = None
            for nd in s["nodes"]:
                if nd["t"] != "table":
                    continue
                for c0, c1, c2 in nd["rows"]:
                    if c0 and not c1 and not c2:
                        pos = POS_MAP.get(strip(c0).upper(), strip(c0).lower())
                    elif c1:
                        words.append({"tp": strip(c1), "pos": pos, "en": strip(c2)})
        if s["title"] == "Examples":
            for nd in s["nodes"]:
                if nd["t"] == "list":
                    for it in nd["items"]:
                        examples.append({"tp": strip(it["html"]), "en": " ".join(strip(x) for x in it["sub"])})
        if s["title"] in ("Translate", "Practise"):
            ans = answers.get(L["n"], [])
            amap = {a["n"]: a for a in ans}
            for nd in s["nodes"]:
                if nd["t"] == "list":
                    for it in nd["items"]:
                        a = amap.get(it["n"])
                        exercises.append({"n": it["n"], "q": strip(it["html"]),
                                          "a": strip(a["html"]) if a else None,
                                          "dir": "tp-en" if s["title"] == "Practise" else "en-tp"})
    L["words"], L["examples"], L["exercises"] = words, examples, exercises


# ---------- 5. dictionary + phrase book ----------
def dict_entries(chlines):
    entries = []
    for l in chlines:
        if l["kind"] != "text" or not l["text"]:
            continue
        if l["x"] < 50 and l["size"] >= 14:
            words = [w.strip() for w in re.split(r"\bor\b", l["text"])]
            entries.append({"word": words[0], "alt": words[1:], "senses": []})
        elif l["x"] >= 60 and entries:
            if l["size"] <= 8.5 or (l["html"].startswith('<span class="sc">')):
                m = re.match(r"([A-Z][A-Z\- ]+?)\s{1,}(.*)$", l["text"])
                if m:
                    entries[-1]["senses"].append({"pos": m.group(1).strip().lower(), "def": m.group(2).strip()})
                    continue
            if entries[-1]["senses"]:
                entries[-1]["senses"][-1]["def"] += " " + l["text"]
    return entries


def phrase_entries(chlines):
    out = []
    for l in chlines:
        if l["kind"] != "text" or not l["text"]:
            continue
        if l["x"] < 50:
            out.append({"tp": l["text"], "en": ""})
        elif out:
            out[-1]["en"] = (out[-1]["en"] + " " + l["text"]).strip()
    return out


dictionary, phrases = [], []
for ch in chapters:
    if "Toki Pona Dictionary" in ch["title"]:
        dictionary = dict_entries(ch["lines"])
    if ch["title"] == "Phrase Book":
        phrases = phrase_entries(ch["lines"])

# ---------- 6. sitelen pona glyphs (from the Hieroglyphs chapter) ----------
os.makedirs(GLYPH_DIR, exist_ok=True)
glyphs = {}
hiero = next((c for c in chapters if c["title"] == "Sign Language"), None)
# Hieroglyphs is a level-2 heading inside the Part 3 run; find its page span
start_pn = next(l["page"] for l in lines if l["kind"] == "text" and l["text"] == "Hieroglyphs" and l["heading"] == 2)
end_pn = next(l["page"] for l in lines if l["kind"] == "text" and l["text"] == "Combined Glyphs")
seq = [l for l in lines if start_pn <= l["page"] < end_pn]
pending = None
for l in seq:
    if l["kind"] == "image":
        pending = l
    elif l["kind"] == "text" and l["text"] and l["italic"] and pending is not None:
        word = l["text"].strip()
        # locate the xref by page + bbox
        for pn, bbox, xref in img_records:
            if pn == pending["page"] and all(abs(a - b) < 2 for a, b in zip(bbox, pending["bbox"])):
                pix = fitz.Pixmap(doc, xref)
                if pix.alpha or pix.n > 3:
                    pix = fitz.Pixmap(fitz.csRGB, pix)
                fn = re.sub(r"[^a-z]", "", word.lower()) + ".png"
                if fn != ".png" and fn not in glyphs.values():
                    pix.save(os.path.join(GLYPH_DIR, fn))
                    glyphs[word] = fn
                break
        pending = None

data = {
    "source": {
        "title": "Toki Pona: The Language of Good",
        "author": "Sonja Lang",
        "edition": "First English edition (2014)",
        "license": "Dedicated to the public domain by the author (April 2026).",
    },
    "lessons": lessons,
    "dictionary": dictionary,
    "phrases": phrases,
    "glyphs": glyphs,
}
with open(OUT, "w") as f:
    json.dump(data, f, ensure_ascii=False, indent=1)

print("lessons", len(lessons), "answers", len(answers))
for L in lessons:
    print(L["n"], L["title"], "| sections:", [s["title"] for s in L["sections"]], "| words", len(L["words"]),
          "| ex", len(L["examples"]), "| exercises", len(L["exercises"]),
          "| missing answers", sum(1 for e in L["exercises"] if not e["a"]))
print("dictionary", len(dictionary), "phrases", len(phrases), "glyphs", len(glyphs))

# ---------- 7. post-processing ----------
POS_WORDS = r"(NOUN|ADJECTIVE|VERB|PARTICLE|PREPOSITION|PRE-VERB|INTERJECTION|CONJUNCTION|NUMBER)"
for L in lessons:
    for w in L["words"]:
        m = re.match(POS_WORDS + r"\s+(.*)$", w["en"])
        if m and not w["pos"]:
            w["pos"] = m.group(1).lower()
            w["en"] = m.group(2)
        w["en"] = re.sub(r";?\s*" + POS_WORDS + r"\s+", lambda mm: "; (" + mm.group(1).lower() + ") ", w["en"]).strip("; ")
        w["en"] = re.sub(r"\s+", " ", w["en"])

# which lesson first introduces each dictionary word (for unlocking cards)
headwords = {}
for e in dictionary:
    headwords[e["word"]] = e["word"]
    for a in e["alt"]:
        headwords[a] = e["word"]
unlock = {}
for L in lessons:
    for w in L["words"]:
        hw = headwords.get(w["tp"])
        if hw and hw not in unlock:
            unlock[hw] = L["n"]


def italic_tokens(obj):
    s = json.dumps(obj, ensure_ascii=False)
    for seg in re.findall(r"<i>(.*?)</i>", s):
        for tok in re.findall(r"[a-z]+", seg):
            yield tok


for L in lessons:
    toks = set(italic_tokens(L["sections"]))
    toks |= {t for e in L["exercises"] if e["a"] and e["dir"] == "en-tp" for t in re.findall(r"[a-z]+", e["a"])}
    for t in toks:
        hw = headwords.get(t)
        if hw and hw not in unlock and L["n"] > 1:
            unlock[hw] = L["n"]
for e in dictionary:
    unlock.setdefault(e["word"], 19)
data["unlock"] = unlock
with open(OUT, "w") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
from collections import Counter
print("unlock per lesson", sorted(Counter(unlock.values()).items()))
