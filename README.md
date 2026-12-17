# FinTrack

Birden fazla ülkede ve para biriminde varlığı olan bir hane için kişisel finans panosu.
Sunucu yok, giriş yok: tüm veriler kullanıcının kendi tarayıcısında (IndexedDB) durur.

Spec: "Kişisel finans uygulaması: proje özeti" (Claude Doc).

## Çalıştırma

```bash
npm install      # npm 10'da bir bağımlılık çözme hatası var; sorun olursa: npx npm@11 install
npm run dev      # http://localhost:5173
npm test         # Vitest testleri
npm run build    # dist/ içine statik site
```

## Yapı

```
src/
  db/
    types.ts       Veri modeli: Kurum, Kalem, Aylık akış, Aylık kapanış, Ayarlar
    db.ts          IndexedDB şeması ve sürüm yükseltmeleri (idb kütüphanesi)
    repo.ts        Okuma/yazma fonksiyonları, tüm veriyi içe/dışa aktarma
  domain/
    value.ts       Hesaplama kuralları (EUR değeri, altın, toplam)
  import/
    prototype.ts   Tek sayfalık prototipin verisini yeni modele çevirir
  i18n/            react-i18next kurulumu, tr.json ve en.json
  domain/defaults.ts  Boş başlayan kullanıcı için varsayılan ayarlar
  domain/rates.ts     ECB kurları (Frankfurter), açılışta çekilir
  components/      Veri listesi, basit ekleme formları, içe aktarma
  App.tsx          Ana sayfa: boş başla / içe aktar, veriler, yedek indir
```

## Teknik kararlar (kısaca neden)

- **Vite**: geliştirme sunucusu anında açılır, `npm run build` sadece statik dosya üretir.
  GitHub Pages gibi bedava bir yerde yayınlanabilir. `base: './'` sayesinde alt klasörde de çalışır.
- **TypeScript**: veri modeli `src/db/types.ts` içinde tek yerde tanımlı; bir alanı
  değiştirince onu kullanan her yer derleme hatası verir. Çeviri anahtarları da tiplidir
  (`src/i18n/i18next.d.ts`): olmayan bir anahtar yazarsan derleme durur.
- **IndexedDB + `idb`**: localStorage yalnızca metin tutar ve ~5 MB ile sınırlıdır;
  IndexedDB yapılandırılmış kayıt, indeks ve transaction sunar. `idb` onun eski
  callback API'sini Promise'e çevirir (Dexie'ye göre çok daha küçük ve öğrenmesi kolay).
  Şema değişince `DB_VERSION` artar ve `upgrade` içine yeni bir adım eklenir.
- **Transaction**: içe aktarma (`replaceAll`) ve kurum silme tek transaction içinde;
  yarıda kalırsa hiçbir şey yazılmaz.
- **Toplamlar saklanmaz**: her toplam `domain/value.ts` içindeki saf fonksiyonlarla hesaplanır.
- **Aylık kapanış değişmez**: `add` ile yazılır, aynı ay ikinci kez kapatılamaz.
- **Kalıcı depolama**: açılışta `navigator.storage.persist()` istenir (veri kaybına karşı 1. katman).
- **i18n**: dil önce kullanıcının seçiminden (localStorage), yoksa tarayıcı dilinden gelir;
  Türkçe ve İngilizce dışındaki dillerde İngilizce açılır.
- **Testler**: Vitest + `fake-indexeddb`, veri katmanını Node içinde gerçek IndexedDB
  API'siyle dener. İçe aktarma testi, toplamın prototipin hesabıyla aynı çıktığını doğrular.

## Başlangıç

- **Boş başla**: varsayılan ayarlarla boş bir kayıt açar, kurlar ECB'den çekilir.
  Kurum ve kalemleri sayfadaki basit formlarla eklersin (tam düzenleme ekranları 4. haftada).
- **Yedeği indir**: tüm veriyi `.json` olarak indirir; aynı kutudan geri yüklenir.

## Prototip verisini taşıma

1. Prototip sayfasında ("Kişisel finans panosu") en alttaki **Yeni uygulamaya aktar** düğmesine bas.
2. Çıkan metni kopyala, FinTrack'teki **Prototipten içe aktar** kutusuna yapıştır.

Gerçek finans verisi depoya girmesin diye `prototype-export*.json` ve `*-backup*.json`
dosyaları `.gitignore` içinde. Testler yalnızca uydurma örnek veri kullanır.

## Lisans

Copyright (C) 2026 Ahmet Oğulcan Çankaya

FinTrack, [GNU Affero General Public License v3.0](LICENSE) veya (tercihine göre) daha sonraki bir sürümüyle
lisanslanmıştır (`AGPL-3.0-or-later`). Kısaca: kodu kullanabilir, değiştirebilir ve dağıtabilirsin; değiştirilmiş
bir sürümü bir web sitesinde kullanıcılara sunarsan, o sürümün kaynak kodunu da aynı lisansla onlara açman gerekir.
Footer'daki "Kaynak kod" bağlantısı bu koşulu sitenin kendisi için karşılar.
