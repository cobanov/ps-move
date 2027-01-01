# Move Studio geliştirme planı

**Hedef** — Bir veya iki PS3 Move kolunu bilgisayara bağla, hareketi doğrula ve aynı oturumda TouchDesigner’a veri gönder. Oyun oynamak isteyen, bilgisayarıyla önceden eşleşmiş kolunu desteklenen bir tarayıcıda doğrudan kullanabilsin.

**Durum** — Windows x64 ve macOS Apple Silicon önizlemeleri 0.1.2 · 1 Ocak 2027 · Başlangıç sürümü [`dee2937`](https://github.com/cobanov/ps-move/commit/dee2937a676485ad98e798191435db6e6e5a215f). Aşağıdaki kutular yeni mimaride yapılacak işleri gösterir. Sayısal kabul hedefleri öneridir. Ölçülen değerler ayrı test kayıtlarında tutulur.

[Ürün](#ürün) · [Mimari](#mimari) · [Uygulama sırası](#uygulama-sırası) · [Kabul testleri](#kabul-testleri) · [Sonraki adımlar](#sonraki-adımlar)

[Windows ve macOS testleri geçti](https://github.com/cobanov/ps-move/actions/runs/53179586403) · [Son birleşik test sonuçları](docs/validation/combined-0.1.2.md) · [Paket içeriği, WASM ve imzalama adımları](docs/validation/release.md). İmzalı dağıtım için Windows yayıncı sertifikası, Apple Developer ID ve noter profili gerekiyor. Beta 1 sürüm notları taslak olarak kaydedildi. Fiziksel kabul ertelendi. Ana dal ve genel indirme adresi değişmedi.

## macOS önizlemesi · 1 Ocak 2027

[Windows ve macOS ortak test dalı](https://github.com/cobanov/ps-move/tree/validation/macos-0.1.2) · [GitHub Actions](https://github.com/cobanov/ps-move/actions/runs/53174782364) · [0.1.2 derleme ve test raporu](docs/validation/macos-0.1.2.md) · [İlk USB kontrolü](docs/validation/macos-zcm1.md). Apple Silicon Mac mini’de 14 Rust ve 4 Node testi, WebKit paneli, eski çizimden iki elli Air Paint kaydı ve iki paketin arşiv kontrolleri geçti. Menü çubuğu, USB akışı, fiziksel donanım ve TouchDesigner için canlı doğrulama bekleniyor. Yerel imza kullanıldı. Developer ID ve noter onayı yok.

## Windows önizlemesi · 1 Ocak 2027

[Windows test dalı](https://github.com/cobanov/ps-move/tree/validation/windows-0.1.2) · [0.1.2 ölçüm ve kurulum raporu](docs/validation/windows-0.1.2.md) · [0.1.1 denetimi](docs/validation/windows-0.1.1.md) · [0.1.0 donanım gözlemleri](docs/validation/windows-native-preview.md). Bir kutu yalnızca birlikte yazılan koşullar tamamlanınca işaretlenir. Fiziksel kabul en son yapılacak.

| Aşama | Tamamlanan | Açık kalan |
| --- | --- | --- |
| 0 | Önceki sürümde tek ve çift kol, kamera açık ve kapalı ölçümler. 10.972 doğrudan rapor incelendi. İki cihazdaki sıra atlaması sayıları 15 ve 374. | Kombine tuş, uzun durgunluk, tekrar bağlantı ve ikinci cihazın sıra atlamaları. |
| 1 | Mac mini üzerinde salt okunur USB aracı, arm64 SDK, macOS uygulaması ve isteğe bağlı PS Eye yardımcısı derlendi. | Mac’te tek ve çift kol, eşleştirme ve yeniden bağlantı en son doğrulanacak. |
| 2–3 | Rust cihaz yönetimi, USB hedef kontrolü, eşleşmede aynı cihazın 12 saniye veri göndermesi koşulu, çıkış hataları, kol başına zamanlama ve VQF. İki canlı akış varken düzenli cihaz taraması atlanıyor. 250 ms boyunca veri gelmezse kol canlı görünmüyor. 10.622 örnekte yönelim karşılaştırması geçti. | İlk eşleşme ve beş yeniden bağlantı, uyku dönüşü, fiziksel çıktı, sapma ve güç davranışı. Eski kayıt defteri müdahalesi otomatik yapılmıyor. |
| 4 | Yerel HTTP, WebSocket, ayarlanabilir OSC portu ve TouchDesigner çift tetik örneği. Eski kayıtların saklanan alanlarıyla üretilen 46.301 paket Python ile bayt düzeyinde eşleşti. 18.060 pakette konum ve yönelim birlikteydi. Ayrı karedeki pozun reddi ve zaman aşımı testi geçti. | TouchDesigner’da güncel alıcı, iki tetik ve bir saatlik akış. Kayıtta olmayan kalite ve jiroskop düzeltme alanlarının karşılaştırılması. |
| 5 | Tauri 2, React ve TypeScript paneli, ortak 3B modeller, tepsi, isteğe bağlı başlangıç, seçilen eski ayarları yedekleyip aktarma. Üç pencere boyutu Edge ve WebKit’te geçti. Windows’ta kurulu pencereyi kapatma, arka planda köprü, ikinci açılışta geri getirme ve çıkış doğrulandı. Mac’te de normal açılış, ikinci başlatma ve çıkış geçti. | Geliştirici araçları olmayan kullanıcı hesabında tepsi, Dock, oturum açılışı ve indirme. |
| 6 | WebHID ve yerel akış için ortak TypeScript tanımı, isteğe bağlı tarayıcı çıkışı. Neon Hat kontrolleri ve site derlemesi geçti. 10.622 raporda ortak WASM filtresi Python VQF referansına JavaScript filtresinden daha yakındı. Yerel Edge yükleme ölçümleri test raporunda. | Ham WebHID kalibrasyonu, iki kol çıkışı ve eşzamanlı kullanım. Test dalında `/play/?motion=wasm` ile Rust filtresi seçilebilir. Varsayılan JavaScript. |
| 7 | PS Eye gözetimi, 100 ms geçerlilik, takip kaybında soluk son konum, Air Paint oturumunu koruma. Eski iki elli çizim açıldı, sekme ve görünürlük değişimi sonrasında JSON karşılaştırıldı, PNG çıktı alındı. 450 karede 900 görünürlük kararı OpenCV ile aynıydı. Rust üzerinden OpenCV denemesi daha yavaştı ve 83 MB ek DLL gerektirdi. | Gerçek mesafe hatası, iki elle yeni çizim ve WebView2 kaydı. |
| 8 | Kamerasız ve özel PS Eye sürümleri için MSI, taşınabilir klasör, ZIP, SHA-256, bağımlılık listesi ve çevrimdışı paket kontrolü. 293 Cargo kaydı ve bileşen bildirimleri paketlendi. GitHub’ın temiz Windows koşucusunda ilk kurulum, kaldırma, 0.1.0 → 0.1.2 → 0.1.0, ayar ve dosya koruması [iki aşamalı denetimin son çalıştırmasında](https://github.com/cobanov/ps-move/actions/runs/53170473974) geçti. | Geliştirici araçları olmayan Windows’ta tam arayüz kontrolü, imza sertifikası, dağıtım incelemesi ve sınırlı beta. |

Önceki Python sürümü ve herkese açık indirme adresi korunuyor. PKG-01’in kurulum bölümü geçti. GitHub koşucusunda WebView2 ve geliştirme araçları hazır olduğu için temiz son kullanıcı sistemi kontrolü açık. Yeni önizlemenin fiziksel kabul tablosunda tüm aşamaları geçen senaryo henüz yok.

## Ürün

| Kullanıcı | İlk başarılı deneyim | Gerekenler |
| --- | --- | --- |
| Oyuncu | Sitede **Kol bağla** ile bir kılıcı hareket ettirir. İkinci kolu ekleyince diğer kılıç da hareket eder. | İşletim sistemiyle eşleşmiş kol, uyumlu masaüstü tarayıcısı, WebHID izni |
| TouchDesigner kullanıcısı | Studio’da PS’ye basar. OSC In CHOP içinde iki kolun tetik değerlerini ayrı ayrı görür. Pencereyi kapatsa da veri akışı sürer. | Move Studio, TouchDesigner. Yönelim ve tuşlar için kamera gerekmez. |
| Sanatçı | PS Eye’ı açar, bir kez ölçek ölçer ve iki eliyle havada çizim yapar. | Desteklenen kamera kurulumu ve Air Paint |
| Geliştirici | Python veya TypeScript ile çalışan Studio’ya bağlanır. Kolu yeniden açmadan hareketi okur. | Yerel WebSocket istemcisi veya OSC alıcısı |

### Sürüm sınırları

- **İlk masaüstü beta** — Windows 11 x64, bir veya iki ZCM1, Bluetooth girişleri, kalibre edilmiş yönelim, RGB, titreşim, panel, OSC ve yerel WebSocket. Kamerasız kurulumda Python, Node.js, Rust, derleyici ve terminal gerekmemeli.
- **macOS beta** — İlk hedef Apple Silicon. Yalnızca gerçek cihazla geçtiği gösterilen model, işletim sistemi ve kol sayısı ilan edilecek. İlk sürüm için Windows ve macOS ayrı ayrı yayınlanabilir.
- **Özellik eşitliği** — PS Eye, optik konum, Air Paint, kayıtlar ve eski istemciler doğrulandıktan sonra Python masaüstü sürümünün yerini alacak.
- **Sonra değerlendir** — ZCM2, Intel Mac, çoklu kamera, Kinect, ağ üzerinden başka bilgisayara aktarım, otomatik güncelleme ve WASM filtresini varsayılan yapma. Her biri için ayrı gerekçe ve test gerekiyor.
- **Kapsam dışında** — Neon Hat’ın oynanış ve görsel değişiklikleri ayrı dalda sürüyor. Bu çalışma yalnızca giriş uyumluluğunu ve dağıtımı kapsıyor.

## Mimari

```text
USB / Bluetooth ──► İşletim sistemine özgü bağlantı ──► Rust cihaz yöneticisi
                                                            │
PS Eye (isteğe bağlı) ──► Optik gözlem ───────────────────────┤
                                                            ▼
                                      Zaman damgalı kol verisi + geçerlilik
                                         ├── WebSocket ─► React / TypeScript / Three.js
                                         ├── OSC UDP ───► TouchDesigner
                                         └── WebSocket ─► Yerel istemciler ve Neon Hat

Eşleşmiş kol ──► Tarayıcı izni ──► WebHID ──► TypeScript giriş katmanı ──► Neon Hat
```

**Karar** — Yerel donanım ve veri işleme için Rust, masaüstü kabuğu için Tauri 2, arayüz için React ve TypeScript. Mevcut Three.js modelleri ve tarayıcıdaki WebHID deneyimi korunacak. İlk prototipte mevcut PS Move API ve VQF kodları ince bir Rust arayüzü üzerinden kullanılacak. Aynı işi yapan ikinci bir Go servisi eklenmeyecek.

**Windows uygulaması** — Kontrol paneli ve Air Paint aynı yerel WebSocket istemcisini paylaşır. Tauri pencereyi, tepsiyi, açılış seçeneğini ve gizleme olaylarını yönetir. Böylece sensör verisi için ikinci bir IPC protokolü gerekmiyor. Neon Hat bağımsız sekmede kendi yerel istemcisini kullanır.

**Cihaz sahipliği** — Masaüstünde her fiziksel kolu tek bir bileşen açacak. Panel, OSC ve SDK aynı işlenmiş veriyi alacak. Pencere kapanınca uygulama tepside kalabilecek. **Çıkış** cihazları bırakacak. Sürekli çalışan bir sistem servisi gerekmiyor.

**Tarayıcı sınırı** — Genel site varsayılan olarak WebHID ile doğrudan çalışacak. Yerel sunucuyu otomatik aramayacak. Masaüstü ile tarayıcı aynı anda erişemezse kullanıcıya hangi uygulamada cihazı serbest bırakacağını göstereceğiz. Aynı anda oyun ve OSC isteyen kullanıcı için önce Studio içinden yerel oyun yolunu doğrulayacağız.

**Python sınırı** — Ürün kurulumu Python gerektirmeyecek. İsteğe bağlı Python istemcisi ve TouchDesigner’ın kendi Python ortamı desteklenebilir. Air Paint’in bağımsız sürümü ayrıca taşınmadan tüm örneklerin Python bağımsız olduğu söylenmeyecek.

### Kodun taşınacağı yerler

Aşağıdaki hedefler önerilen dizinlerdir. Mevcut kaynaklar aşama aşama taşınacak. Rust çalışma alanı ve Tauri yapılandırması `desktop/` altında kalacak.

| Bugünkü kaynak | Hedef | Korunacak davranış |
| --- | --- | --- |
| [Cihazlar](src/core/move.py) ve [eşleştirme](src/bluetooth/pair.py) | `desktop/crates/move-device/` | USB ve Bluetooth ayrımı, iki sabit kimlik, pil, ışık, titreşim, yeniden bağlanma |
| [Yönelim](src/tracking/orientation.py) | `desktop/crates/move-motion/` | VQF, eksen dönüşümü, sapma düzeltmesi, iki merkezleme biçimi |
| [Optik takip](src/tracking/optical.py) ve [kamera yardımcıları](native/ps-eye/) | `desktop/crates/move-optical/` ve mevcut C++ araçları | İki küre, ölçek, görünürlük, veri yaşı |
| [Yerel sunucu](src/bridge/dashboard.py) ve [OSC](src/bridge/osc_bridge.py) | `desktop/crates/move-bridge/` | Eski uç noktalar, mesaj biçimi, hız ve bağlantı kaybı |
| [Studio arayüzü](ui/) | `desktop/src-tauri/` ve `desktop/frontend/` | Sabit panel, modeller, grafikler, kamera ve kontroller |
| [WebHID](games/neon-hat/webhid.js) ve [rapor çözücü](games/neon-hat/move-input.js) | Önce mevcut oyun, sonra `sdk/typescript/` | Tarayıcı izni, iki bağımsız kol, ilk harekette önizleme |
| [Python istemcisi](src/bridge/client.py) ve [örnekler](examples/) | `sdk/python/` ve `examples/` | Mevcut kullanıcı kodu, Air Paint kayıtları ve TouchDesigner ağı |

## Uygulama sırası

| Aşama | Başlatma koşulu | Karar vermek için gereken kanıt |
| --- | --- | --- |
| 0–1 · Referans ve macOS | Mevcut Windows sürümü çalışıyor | Windows ölçümleri, Mac’te doğrudan bağlantı deneyi ve model bazlı sonuç |
| 2–3 · Rust prototipi | Referans kayıtları hazır | İki koldan bağımsız gerçek rapor, çıktı ve yönelim karşılaştırması |
| 4 · Yerel bağlantılar | Rust veri biçimi sabit | Mevcut TouchDesigner ve Python istemcileriyle uyumluluk |
| 5 · Masaüstü beta | Yerel bağlantılar çalışıyor | Temiz makinede kurulabilen, kamerasız çalışan paket |
| 6–7 · Tarayıcı ve optik | Ortak alanlar tanımlı | WebHID bağımsız çalışıyor. Kamera kaybında hatalı konum üretilmiyor. |
| 8 · Dağıtım ve geçiş | İlgili platformun kabul testleri tamam | İmzalı paket, geri dönüş deneyi ve belgelenmiş destek tablosu |

### 0. Çalışan sürümü referans al

- [x] Mevcut Windows kurulumunu, kullanıcı ayarlarını ve kalibrasyonları koru. Rust denemelerini ayrı çalışma alanında yap. Aynı kola iki masaüstü okuyucuyu birden bağlama.
- [x] [Mevcut testleri](README.md#development) çalıştır. Sürüm kimliğini, işletim sistemini, Bluetooth adaptör modelini, kol modelini ve kamera durumunu kaydet.
- [ ] Bir kolla, ardından iki kolla en az 60 saniye veri topla. Kol başına rapor hızı, raporlar arası sürelerin ortancası ve 95. yüzdeliği, sıra boşlukları, CPU ve bellek kullanımını kaydet. Ölçümü kamera kapalı ve açıkken ayır.
- [ ] Durgunluk, üç eksende dönüş, masaya bırakıp geri alma, tetik taraması, aynı anda tuş basımı, kısa takip kaybı ve yeniden bağlantı için gerçek ölçüm kayıtları hazırla.
- [x] Test kayıtlarından Bluetooth adreslerini, seri numaralarını, kişisel dosya yollarını ve kamera görüntülerini çıkar. Mevcut [hareket testlerini](tests/test_power.py) ve [takip gözlemlerini](tests/preview-observations.json) yeniden kullan.

**Bittiğinde** aynı fiziksel rapor dizisi eski ve yeni hesaplamalara verilebilmeli. Kayıt oynatma sonuçları ile canlı donanım sonuçları ayrı raporlanmalı.

### 1. macOS ve ZCM1 için ilk bağlantıyı doğrula

**En büyük belirsizlik** modern macOS’ta PS3 nesli ZCM1’in ilk Bluetooth bağlantısı. [PS Move API #457](https://github.com/thp/psmoveapi/issues/457) otomatik eşleştirme sorununu izliyor. [#527’deki deneme](https://github.com/thp/psmoveapi/pull/527) ZCM2’de kullanıcı onayıyla bağlantı bildirmiş, ZCM1’de PIN ekranı görülmüş. İki modeli ayrı değerlendir.

- [x] Apple Silicon Mac’in macOS sürümünü, mimarisini ve Bluetooth donanımını kaydet.
- [ ] Önce tek şarjlı ZCM1 ve doğrulanmış bir Mini-USB veri kablosu kullan.
- [ ] İlk denemede yalnızca USB algılamayı, cihaz modelini ve erişilebilir özellik raporlarını oku. Kolun eşleştiği bilgisayarı değiştirmeden bu aşamayı tamamla.
- [ ] Eşleştirme yazımı öncesinde kullanıcıya o kolun Windows’a dönmek için yeniden eşleştirme gerektireceğini açıkla. Diğer kolu Windows’ta referans olarak bırak.
- [ ] [PS Move API eşleştirme akışını](https://psmoveapi.readthedocs.io/en/latest/pairing.html) dene. USB’ye yazma, adresi geri okuma, kabloyu çıkarma, PS’ye basma, macOS izni ve ilk canlı HID raporunu ayrı ayrı kaydet.
- [ ] PIN ekranı veya bağlantı reddi çıkarsa son başarılı adımı kaydet. Sistem Bluetooth veritabanını düzenleme, güvenlik ayarlarını kapatma veya diğer eşleşmeleri silme.
- [ ] Başarılıysa tuş, tetik, hareket, renk ve titreşimi doğrula. Kapatıp açma, uyku sonrası bağlantı ve bilgisayarı yeniden başlatma denemelerini yap. Sonra ikinci kolla eşzamanlı raporları kontrol et.
- [ ] Deneme bitince kullanıcının tercih ettiği ana bilgisayarda yeniden bağlantıyı doğrula. Cihaz adresi içermeyen bir uyumluluk tablosu hazırla.

**Karar** — Tek kolla başarı yalnızca tek kol desteğine kanıt olur. İlk eşleştirme başarısızsa macOS için doğrudan ZCM1 desteğini deneysel tut. Windows geliştirmesine devam et. Gerekirse başka bir bilgisayardan Mac’teki TouchDesigner’a veri göndermeyi ayrı ve açıkça etkinleştirilen bir seçenek olarak araştır.

### 2. Rust ile tek ve çift kol prototipi

- [x] `desktop/` altında Cargo çalışma alanı oluştur. İlk çıktı geliştiriciye yönelik bir komut satırı aracı olsun. Henüz arayüz veya paketleyici ekleme.
- [ ] [PS Move API 4.0.12](https://github.com/thp/psmoveapi/releases/tag/4.0.12) ile gerekli C çağrılarını izole et. Sürüm, mimari, dosya bütünlüğü, yeniden dağıtım izni ve cihaz tutamaçlarının hata halinde bırakıldığını doğrula. HIDAPI’yi yalnızca gereken düşük seviyeli işlemlerde kullan.
- [x] Windows’ta algılama, açma, rapor okuma, çıkış gönderme ve kapatma işlemlerini tek cihaz yöneticisinde topla. Eşleştirmeyi ortak hareket hesabından ayır.
- [x] macOS için cihaz erişimini ortak Rust yöneticisine bağla. USB hedefi yazımını macOS onay penceresine ayır. Eşleştirme denemesinin sonucunu Windows ile ortak, seçili cihaza bağlı canlı veri kontrolüne bağla.
- [ ] Windows’ta mevcut USB doğrulamasını, HID hizmeti kontrolünü ve yeniden bağlanmayı koru. Birden fazla adaptör veya belirsiz hedef varsa otomatik yazma yapma. Geçici radyo ayarlarını hata ve iptal durumunda da geri yükle.
- [ ] Yükseltilmiş yetkiyi yalnızca gerçekten gereken eşleştirme adımında iste. Normal paneli yönetici olarak çalıştırma. Ayrı bir eşleştirme programı indirtme.
- [ ] Kullanılabilirlik durumlarını ayır. USB önizlemesi, Bluetooth bağlı ama rapor bekliyor, canlı veri, ışık tasarrufu, bağlantı kaybı ve yeniden bağlantı kullanıcıya farklı görünmeli.
- [ ] Kol numarasını fiziksel cihazla ilişkilendir. Sağ ve sol görünümü değiştirmek OSC numarasını değiştirmemeli. Bir kolu kapatmak diğerinin veri akışını durdurmamalı.
- [ ] Tuşları, 0–255 tetiği, pil bantlarını, şarj durumunu, ham ve kalibre sensörleri karşılaştır. RGB seçimini ve 350 ms titreşimi cihaz üzerinde kullanıcıyla doğrula. Çıkışta motoru durdur ve tutamaçları bırak.

**Bittiğinde** iki kolun her biri bağımsız okunabilmeli. Beş kapatıp açma denemesinde kol numaraları korunmalı. USB bağlıyken giriş yoksa canlı veri gösterilmemeli.

### 3. Yönelim ve güç davranışını taşı

- [x] [VQF’nin C++ uygulamasını](https://vqf.readthedocs.io/en/latest/) mevcut parametrelerle Rust’tan çağır. İlk sürümde aynı filtreyi kullanarak dil değişiminin etkisini filtre değişiminden ayır.
- [x] Her ZCM1 raporundaki iki hareket örneğini zaman sırasıyla işle. Gerçek rapor hızını, eksen dönüşümlerini ve birimleri koru. Kayıp ve yinelenen raporları işaretle. Bağlantı yenilendiğinde önceki oturumun zamanını kullanma.
- [ ] Durgunlukta jiroskop sıfır kaymasını öğren. Yavaş dönüş ve titreşim sırasında yanlış durağanlık algısını test et. Manyetometre verisini sun, yeni bir manyetik yön düzeltmesini ayrıca doğrulamadan etkinleştirme.
- [x] **Recenter** yalnızca yatay yönü sıfırlasın. **Full** o anki eğimi de dik kabul etsin. Start + Select’i 0,7 saniye tutma kısayolunu ve iki kolun bağımsız referanslarını koru.
- [x] Aynı kayıtta iki yönelim arasındaki açıyı normalize edilmiş kuaterniyonlarla ölç. `q` ve `−q` aynı dönüşü ifade eder. Karşılaştırmada `2 × acos(clamp(abs(dot(q1, q2)), 0, 1))` kullan ve sonucu dereceye çevir.
- [ ] **Idle light** yalnızca küreyi söndürsün. Masaya hafif dokunmak ışığı uyandırmasın. Kolu kaldırmak veya tuşa basmak uyandırsın. Bluetooth raporları sürdüğü sürece bu durumu cihazın kapandığı şeklinde etiketleme.

**Bittiğinde** aynı kayıt üzerinde ısınma sonrasındaki açısal farkın 95. yüzdeliği için başlangıç hedefi 1° veya altı. Ayrıca beş dakikalık fiziksel durgunluk ve masadan geri alma testini eski sürümle kıyasla. Yazılımlar arası farkı gerçek dünya doğruluğu olarak sunma.

### 4. TouchDesigner ve yerel istemcileri bağla

Bu aşamayı görsel arayüzden önce tamamla. İlk uçtan uca örnek, sol tetikle bir şeklin boyutunu ve sağ tetikle rengini değiştiren bir TouchDesigner ağı olsun.

| Arayüz | Korunacak sözleşme |
| --- | --- |
| OSC | UDP `127.0.0.1:9000`, `/move/0/` ve `/move/1/`, kol başına raporla ilişkili paket |
| Hareket | `quat` sırası W X Y Z, ivme g, açısal hız rad/s. Kalibrasyon yoksa ham alanlar ayrı. |
| Konum | Metre cinsinden X sağa, Y yukarı, Z kameradan uzağa. `pose` sırası X Y Z W X Y Z. |
| Tetik | OSC `trigger` 0–1, `trigger_raw` 0–255. Mevcut WebSocket örneğindeki `trigger` 0–255 kalır. |
| Yerel veri | `http://127.0.0.1:8765/state` ve `ws://127.0.0.1:8765/ws`. Mevcut alanları, oturum ve kare numaralarını koru. |
| Komutlar | `color`, `pulse`, `center`, `eye`, `calibrate`, `resetScale`, `exposure`, `idleDelay`. İstek kimliğiyle başarı veya hata yanıtı dön. |

- [x] [OSC sözleşmesini](docs/OSC.md) otomatik karşılaştır. Aynı gerçek rapor için Python ve Rust çıkışlarındaki adresleri, veri türlerini, dizilimi ve değerleri kontrol et. Sürüm bilgisini geriye uyumlu ekle.
- [ ] [TouchDesigner alıcısını](examples/touchdesigner/touchdesigner.py) değişiklik yapmadan çalıştır. İlk testte `/move/0/trigger` ve `/move/1/trigger` kanallarını bağımsız gözle. [OSC In CHOP](https://derivative.ca/UserGuide/OSC_In_CHOP) ile Air Paint’in aynı portu birlikte açmasını önle.
- [x] Geçerli birleşik konum için aynı pakette `connected = 1`, `pose_valid = 1` ve `pose_frame = frame` koşullarını ara. Bağlantı kaybında geçerliliği sıfırla. Alıcıda zaman aşımını koru.
- [ ] Yavaş tüketicinin sensör okumasını geciktirmemesi için istemci kuyruklarını sınırla. Eski ekran güncellemeleri elenebilir. Tek seferlik tuş olaylarını ve komut yanıtlarını kaybetme.
- [x] Varsayılan dinleme adresi yalnızca geri döngü arayüzü olsun. Host ve Origin denetimini koru. Uzak sayfalara, kamera görüntülerine veya cihaz yazma komutlarına genel izin verme. Port kullanımda ise çalışan örneği tanı veya açık hata göster.
- [x] [Python istemcisinin](src/bridge/client.py) `state()`, `updates()` ve `command()` çağrılarını doğrula. TypeScript istemcisinden bağlantı, abonelik, yeniden bağlantı ve temiz kapanışı dene.

**Bittiğinde** iki kol bir saat boyunca Studio ve TouchDesigner’a eşzamanlı veri gönderebilmeli. Bağlantı kesilince eski değerler geçerli kabul edilmemeli. Tek kolun yeniden bağlanması diğerinin çizgisini kesmemeli.

### 5. Tauri masaüstü uygulamasını çıkar

- [x] [Tauri 2](https://v2.tauri.app/concept/architecture/) ile paketlenmiş yerel arayüz oluştur. React ve TypeScript’e ekran ekran geç. Önce mevcut [3B modeli](ui/zcm1.js), grafik davranışını ve koyu, sade yerleşimi koru.
- [x] İlk açılışta kullanıcıya **Kol bağla** ve **Zaten eşleştirdim** seçeneklerini göster. USB veri kablosu, tek kol seçimi, PS tuşu, canlı Hz ve tetik kontrolüyle ilerle. İkinci kol isteğe bağlı olsun.
- [x] Panelde her kolun yönelimi, bağlantısı, pil bandı, Hz değeri, tuşları ve tetiği görünsün. Küre rengi, titreşim, kalibrasyon ve ışık tasarrufu ayarları erişilebilir kalsın.
- [x] Kamera kapalıyken ortadaki alanın boyutu sabit kalsın. Kamera açılmadıysa görüntü talep etme. Kamera zorunluluğu yalnızca optik özelliklerde gösterilsin.
- [x] Kurulu Windows uygulamasını açılır açılmaz kapat. Köprünün çalışmaya devam ettiğini ve ikinci başlatmanın ilk pencereyi geri getirdiğini doğrula. Mac’te boş uygulama profiliyle açılış ve tek süreç kontrolünü çalıştır.
- [ ] Pencereyi kapatma ile **Çıkış** davranışlarını ayır. Windows sistem tepsisi ve macOS menü çubuğundan durumu göster. Arka planda gereksiz 3B çizimi durdur, etkin OSC akışını sürdür. Oturum açılışında başlatma isteğe bağlı olsun.
- [ ] Kullanıcı ayarlarını işletim sisteminin uygulama verisi klasörüne taşı. Eski `.slots.json`, `.idle.json` ve `.eye.calibration` dosyalarını kullanıcı seçimiyle kopyala. Bozuk dosyayı veya eski profili ezme. Yeni bilgisayarda Bluetooth eşleşmesini ayrıca doğrula.
- [ ] Çalışan uygulamanın yalnızca bir örneği cihazlara sahip olsun. İkinci başlatma mevcut pencereyi öne getirsin. Kapanışta kamera, titreşim, soketler ve cihazlar serbest kalsın.

**Bittiğinde** temiz Windows makinesinde kullanıcı paketi açıp bir kolu eşleştirebilmeli, bir tetik değerini TouchDesigner’da görebilmeli ve pencereyi kapattıktan sonra veri almaya devam edebilmeli. Bu deneme sırasında Python, terminal veya geliştirme aracı kurulmayacak.

### 6. Tarayıcı oyununu ve SDK’yı bağımsız tut

- [ ] [Neon Hat](https://psmove.cobanov.dev/play/) mevcut [WebHID](https://developer.chrome.com/docs/capabilities/hid) akışını Studio kapalıyken de korusun. Tarayıcı ve cihaz desteğini kontrol et. İlk Bluetooth eşleştirmesini tamamlamamış kişiyi uygun rehbere yönlendir.
- [ ] İlk kol bağlanınca canlı önizleme açılsın. İkinci kol bağımsız katılsın. Hazırlık, merkezleme ve puanlama kendi durumlarını korusun. Kayıp kolda hayalet hareket veya tuş olayı üretme.
- [x] Paylaşılan TypeScript giriş tanımına veri kaynağı, model, kalibrasyon, yetenekler, zaman, geçerlilik ve bağlantı durumunu ekle. Doğrudan WebHID ile yerel köprünün sunduğu verileri ayrı belirt. Desteklenmeyen bir komuta açık hata döndür.
- [ ] RGB ve titreşimin doğrudan tarayıcıdan yazılmasını iki farklı fiziksel kolda dene. WebHID erişimi tek başına çıktı desteğine kanıt sayılmayacak.
- [ ] Masaüstüyle tarayıcının aynı anda bağlantısını Windows ve macOS’ta ayrı değerlendir. Cihaz erişimi çakışırsa diğer bağlantıyı izinsiz kapatma.
- [x] Tarayıcıda isteğe bağlı Rust/WASM filtresini, iki kolun ayrı durumunu ve modül yüklenemezse JavaScript’e dönüşü ekle. Gerçek kayıtlarla yazılım karşılaştırmasını ve Edge’de yükleme yollarını doğrula.
- [x] WASM kararını gerçek ölçümle ver. Mevcut JavaScript filtresini ve ortak hesaplama modülünü aynı hareket kaydıyla karşılaştır. Doğruluk veya bakım avantajı gösterilemezse ek derleme zinciri kurma.

**Bittiğinde** yalnızca tarayıcıyla oynama ve yalnızca Studio ile TouchDesigner kullanma birbirinden bağımsız çalışmalı. Oyun dalındaki değişiklikler kendi testleriyle birleştirilmeli.

### 7. PS Eye ve Air Paint özelliklerini taşı

- [ ] Kamera sürecini ayrı tut. Önce mevcut [C++ yardımcıları](native/ps-eye/) ve kayıtlı gözlemlerle uyumluluğu ölç. macOS’ta kamera erişimi ve paketlenmiş yardımcıyı ayrıca doğrula. Kamera açılmazsa yönelim ve OSC devam etsin.
- [x] Optik takip için Rust üzerinden OpenCV kullanımını dene. Paket boyutunu, derleme desteğini, işlemci yükünü ve ölçüm gecikmesini kaydet. Çalışan C++ katkısını yalnızca gerekçesi varsa değiştir.
- [ ] Önizleme, pozlama, iki renkli küre takibi ve ortak derinlik ölçeğini taşı. Lens ile küre merkezi arasında 50 cm kullanarak ayarla. 75 ve 100 cm’de tekrar ölç. Her mesafedeki hatayı ayrı bildir.
- [x] Optik gözlem için mevcut 100 ms tazelik sınırını koru. Kısa kayıpta arayüz son konumu soluk göstersin ve geri dönüşü yumuşatsın. Ölçüm geçersizken OSC’ye geçerli konum yazma.
- [ ] [Air Paint](examples/air-paint/README.md) için iki tetikle aynı anda çizim, el bazında geri alma ve temizleme, yörüngede dönüş, PNG ve JSON kaydını doğrula. 150 ms zaman aşımını koru. Kayıp sonrası yeni çizgi başlat.
- [x] Bağımsız tuvali TypeScript ve Three.js ile Studio’ya taşı. Mevcut iki elli JSON kaydını açıp tekrar dışa aktar. Eski bağımsız aracı eşdeğer sonuç alınana kadar sakla.
- [ ] TouchDesigner projesinin kendi Python ortamında yeni köprüyle çalıştığını doğrula.

**Bittiğinde** kısa örtme, bir saniyelik kayıp, iki kürenin kesişmesi ve kamera bağlantısının kesilmesi ayrı ayrı denenmeli. Eski ve yeni konum arasında istenmeyen çizgi oluşmamalı. Her iki elin basınçlı noktaları kaydedilen dosyada bulunmalı.

### 8. Paketle, doğrula ve aşamalı geç

- [ ] [Dağıtım sürecini](https://v2.tauri.app/distribute/) Windows x64 için imzalı MSI, doğrulanan macOS mimarileri için imzalı ve noter onaylı uygulama içeren DMG üretecek şekilde hazırla. İlk kurulum ile sonraki çevrimdışı kullanımı ayrı test et.
- [ ] PS Move API, HIDAPI, VQF, kamera araçları, OpenCV, libusb, WebView ve arayüz bağımlılıkları için sürüm, lisans, mimari ve dağıtım koşullarını kaydet. Ürün paketinde Python yorumlayıcısı, pip, sanal ortam veya kullanıcıya ait kayıt bulunmadığını kontrol et.
- [x] Windows ve macOS işlerini ayır. Windows için biçimlendirme, Clippy, birim testleri, TypeScript tür kontrolü, tarayıcı derlemesi, poz geçerliliği, paket içeriği ve kurulu uygulamanın çevrimdışı kontrolünü otomatikleştir.
- [x] macOS arm64 uygulamasını, standart ve özel kamera sürümlerinin DMG ve ZIP içeriklerini, dinamik kütüphaneleri ve yerel imzaları doğrula.
- [ ] Windows ve macOS’ta paketli kullanıcı arayüzünün açılışını, tepsiyi, cihazları ve canlı donanım sonuçlarını ayrı raporla.
- [ ] İmzalama anahtarlarını depo dışında tut. Paket sürümünü, sağlama toplamını, desteklenen donanımı ve bilinen sorunları yayın notlarına ekle. Otomatik güncelleme açılmadan önce imza doğrulamasını ve başarısız güncellemeyi test et.
- [x] İngilizce ve [Türkçe kılavuzları](docs/README.tr.md), [OSC belgesini](docs/OSC.md), [Air Paint kurulumunu](examples/air-paint/README.md) ve web sitesini aynı sürümle güncelle. **Tarayıcıda oyna** ve **Move Studio’yu indir** akışlarını ayrı tut.
- [ ] Önce sınırlı bir beta yayınla. Yükseltme, kaldırma, önceki sürüme dönme ve ayarların korunması denemelerinden sonra indirme bağlantısını değiştir. Desteklenmeyen Mac yapılandırmasını indirme ekranında açıkça belirt.

**Geri dönüş** — Taşımadan önce çalışan Python sürümünün kaynak kimliğini, bağımlılıklarını ve başlatıcılarını koru. Sorunda yeni uygulamadan tamamen çık, cihazların ve 8765 portunun bırakıldığını doğrula, ardından önceki kurulumdaki `Start.cmd` ile aç. İki sürümü aynı ayar dosyasına yazdırma. Ana bilgisayar değişmişse Bluetooth eşleştirmesini ayrıca geri al. Yeni sürüm tüm gerekli kabul testlerini geçene kadar eski kurulum yolunu kaldırma.

## Kabul testleri

Sonuçlar için **geçti**, **kaldı**, **engelli** veya **denenmedi** kullan. Donanım görülmediyse doğrulanmış sayma. Her kayıt sürüm kimliği, platform, cihaz modeli, kol sayısı, adımlar, ölçüm ve gözlenen sonucu içersin. Sürüme özel sonuçları `docs/validation/` altında tut. Ham kişisel kayıtları depoya ekleme.

| Kimlik | Deneme | Geçiş koşulu |
| --- | --- | --- |
| BT-01 | Temiz sistemde USB ile ilk eşleştirme | PS’ye basınca USB çıkarılmış halde gerçek sensör ve tuş raporu gelir. Diğer Bluetooth cihazları çalışır. |
| BT-02 | İki kol, beş yeniden bağlantı ve uyku sonrası dönüş | Kimlikler korunur. Bir kolun kaybında diğeri kesilmez. |
| IO-01 | Her iki kolda tuşlar, tetik, pil, RGB ve titreşim | Dokuz dijital giriş, analog aralık, pil bandı ve fiziksel çıktılar ayrı ayrı doğrulanır. |
| IMU-01 | Durgunluk, hızlı dönüş, yavaş dönüş ve iki merkezleme biçimi | Yön ve eksenler doğru. Kayıt karşılaştırması ve fiziksel sapma ölçümleri raporlanır. |
| PWR-01 | Masaya hafif dokunma, kaldırma, tuşa basma | Işık gereksiz uyanmaz. Gerçek kullanımda geri gelir. Güç tüketimi ölçülmeden pil ömrü iddiası yapılmaz. |
| OSC-01 | İki kol, bir saat, pencere kapalı, TouchDesigner açık | İki ayrı akış sürer. Yeniden bağlanınca eski poz geçerli kalmaz. Sürekli bellek artışı veya kilitlenme görülmez. |
| WEB-01 | Studio kapalıyken eşleşmiş kolla tarayıcıdan oyun | İzin, canlı önizleme, hazırlık, gerçek isabet, bağlantı kesme ve yeniden bağlanma çalışır. |
| CAM-01 | 50 cm ayar, farklı mesafeler, kısa ve uzun örtme | Ölçüm hatası kaydedilir. Kayıpta geçerlilik düşer. Yalnızca ekrandaki geçiş yumuşatılır. |
| ART-01 | İki elle çizim ve kayıt | PNG okunur. JSON’da iki elin konumları ve basınçları vardır. Takip kaybında çizgi atlamaz. |
| PKG-01 | Temiz kurulum, yükseltme, kaldırma ve geri dönüş | Geliştirme araçları olmadan çalışır. Kullanıcı ayarları ve çizimler korunur. |

**Yayın kararı** — Her işletim sistemi için ayrı tablo doldur. Kamerasız beta için BT, IO, IMU, PWR, OSC ve PKG satırları geçmeli. Tarayıcı oyunu için WEB, optik çizim için CAM ve ART sonuçlarını ayrıca göster. Başarısız bir özelliği o platformun destek listesine ekleme.

### Mevcut sürümü kontrol etme

Windows’ta mevcut proje kökünde, kurulum tamamlandıktan sonra çalıştır. Bu kontroller cihaz eşleştirmez. Sonuçları yeni Rust testleriyle birlikte sakla.

```powershell
.venv\Scripts\python.exe -B -m unittest discover -s tests
node tests/games.mjs
node tests/test-preview.mjs
```

## Sonraki adımlar

1. Windows ve macOS’ta geliştirici araçları olmayan kullanıcı hesabında menüleri, oturum açılışında başlatmayı, dosya indirmeyi ve çevrimdışı yeniden açmayı doğrula. Mevcut oturumu ve genel indirme bağlantısını koru.
2. Kilit dosyasında serde 1.0.229 yerine 1.0.230 seçildi. Dağıtım incelemesini, gerçek sertifika ile imzalamayı ve zaman damgası doğrulamasını tamamla. PS Eye paketini yerel tut.
3. Windows fiziksel testlerini en son tek oturumda grupla. Önce BT, IO, IMU ve PWR, sonra WEB, CAM ve ART, en son bir saatlik OSC akışını çalıştır. Sonuçları yapı numarasına göre ayır.
4. Mac paketini önce yeni bir kullanıcı profilinde aç. Son aşamada [salt okunur USB kontrolü](docs/validation/macos-zcm1.md) ile başla. Seçilen tek kolla eşleştirme ve yeniden bağlantı başarılı olursa ikinci kola geç. Seri numarası ve Bluetooth adresi kaydetme.
