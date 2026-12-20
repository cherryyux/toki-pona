# toki-pona — kod haritası

Bu repoda birbirinden ayrı **iki site** var. İkisi de aynı Supabase projesini ve aynı hesapları kullanıyor.

| Site | Adres | Dosyalar |
|---|---|---|
| **Flashcard sitesi** (ilk yapılan) | `cherryyux.github.io/toki-pona/` | Kökteki `index.html` |
| **Öğrenme uygulaması** | `cherryyux.github.io/toki-pona/app/` | `app/` klasörü |

İkisi de derleme adımı olmadan çalışan düz HTML/CSS/JS. GitHub Pages `main` dalından yayınlıyor.

## Büyük resim

```
Flashcard sitesi (index.html)
   └─ Supabase: words, sentences, rules (içerik; herkes okur, sadece admin yazar)
                progress (kullanıcının hangi kartı bildiği)

Öğrenme uygulaması (app/)
   ├─ app/data/pu.json      ── kitabın 19 dersi, sözlük, deyimler (tools/convert_pu.py ile üretildi)
   ├─ app/data/lessons.json ── bu uygulama için yazılmış kısa dersler
   ├─ app/glyphs/           ── sitelen pona işaretleri (120 kelime, PNG)
   └─ ilerleme: localStorage ──(giriş yapılmışsa)──> Supabase: app_progress
```

## Dosya haritası

| Dosya / klasör | Ne iş yapar |
|---|---|
| `index.html` | Flashcard sitesinin tamamı: kelime, cümle ve gramer kartları, quiz, bölümlere göre filtre, giriş ve admin düzenleme ekranı. |
| `supabase-migration.sql` | Flashcard sitesinin güvenlik kuralları, `progress` tablosu, bölüm (`chapter`) sütunları ve kendine admin yetkisi verme talimatı. |
| `supabase-app-progress.sql` | Öğrenme uygulamasının `app_progress` tablosu (kullanıcı başına tek satır). |
| `app/index.html` | Uygulamanın iskeleti: menü ve boş bir `#view` alanı. İçeriği `app.js` doldurur. |
| `app/js/app.js` | Uygulamanın bütün mantığı (aşağıda). |
| `app/css/app.css` | Uygulamanın görünümü. |
| `app/data/pu.json` | Kitaptan çıkarılmış içerik: dersler, sözlük (120 kelime), deyimler. Elle düzenlenmez, script üretir. |
| `app/data/lessons.json` | Uygulama için yazılmış dersler ve alıştırmalar. Ders eklemek ya da düzeltmek için bakılacak yer. |
| `app/glyphs/` | Her kelimenin sitelen pona işareti. |
| `app/sw.js`, `app/manifest.webmanifest`, `app/icons/` | Telefona kurulum ve internetsiz çalışma. |
| `tools/convert_pu.py` | Kitabın PDF'ini `pu.json`'a ve `glyphs/` resimlerine çeviren Python scripti (`pymupdf` gerekir). |

## Flashcard sitesi (`index.html`)

Kod `// ── BÖLÜM ──` başlıklarıyla ayrılmış: `AUTH` (giriş, kayıt, ilerleme), `LOAD FROM SUPABASE` (`loadAll`), `DECK CONFIG` (hangi bölümler çalışılacak), `FLASHCARD`, `QUIZ`, `ADD / EDIT / DELETE WORDS`, `SENTENCES`, `RULES`.

- **İçerik:** `words`, `sentences`, `rules` tabloları. Herkes okuyabilir, sadece admin ekleyip değiştirebilir. Admin olmak `auth.users` içindeki `app_metadata.is_admin` ile belirleniyor; bunu sadece Supabase panelinden SQL ile değiştirebilirsin (adımlar `supabase-migration.sql`'in sonunda).
- **İlerleme:** `progress` tablosu, her kart için "biliyorum/bilmiyorum". Herkes sadece kendisininkini görür.

## Öğrenme uygulaması (`app/js/app.js`)

Kod `// ----… bölüm` başlıklarıyla ayrılmış:

| Bölüm | Ne yapıyor |
|---|---|
| `state` | İlerleme nesnesi `P`: kitap dersleri (`book`), uygulama dersleri (`mine`), kart tekrarları (`srs`), ayarlar. `localStorage`'da `tokipona.v1` anahtarında. |
| `data` | `pu.json` ve `lessons.json`'u yükler. |
| `router` | Adres çubuğundaki `#` kısmına göre ekran seçer: `#book`, `#book/3`, `#phrases`, `#lessons`, `#lessons/2`, `#cards`, `#dictionary`. |
| `book: …` | Kitabın dersleri, tablolar, alıştırmalar, deyimler. |
| `dictionary` | Sözlük ve işaretler. |
| `cards (SRS)` | Aralıklı tekrar. `schedule()` verdiğin cevaba göre (again, hard, good, easy) kartın bir dahaki gösterim zamanını hesaplar: bildikçe aralık uzar, bilmeyince kısa süre sonra tekrar gelir. Kelimeler dersleri bitirdikçe açılır. |
| `my lessons` | Uygulama dersleri ve alıştırma oynatıcısı (`runPlayer`). |
| `account + cloud sync` | Giriş yapılmışsa ilerlemeyi `app_progress` tablosuna yazar. `merge()` iki kopyayı birleştirir: her parçada zaman damgası yeni olan kazanır. Değişiklikten kısa süre sonra kendiliğinden yükler. Sadece `github.io` ve `localhost`'ta çalışır. |
| `boot` | Açılış. |

**Önbellek (`app/sw.js`):** dosyaları önce önbellekten verir, arkada internetten günceller. Bu yüzden bir değişiklik telefonda bir sonraki açılışta görünür. Önbellek adı `tokipona-v3`; köklü bir değişiklikte numarayı artırmak eski önbelleği temizler.

## Kitap içeriği hakkında

`pu.json` Sonja Lang'in *Toki Pona: The Language of Good* (2014 İngilizce baskı) kitabından üretildi; yazar bu baskıyı Nisan 2026'da kamu malı yaptı. Kitaptaki üçüncü kişilere ait malzemeler (çizgi romanlar, işaret dili çizimleri, sitelen sitelen kaligrafisi) bilerek alınmadı.

Not: `README.md` uygulamanın ilerlemesini sadece tarayıcıda tuttuğunu söylüyor; artık giriş yapılırsa hesaba da eşitleniyor.
