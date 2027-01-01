<div align="center">

# Move Studio

**Apple Silicon önizlemesi 0.1.2** · [Mac uygulamasını derleme](../desktop/README.md#apple-silicon-preview) ve [macOS test raporu](validation/macos-0.1.2.md). Paket Python gerektirmiyor. ZCM1 eşleştirmesi deneysel. USB hedefini değiştirmek Windows’a dönüşte yeniden eşleştirme gerektirebilir. İlk kablosuz bağlantı doğrulanana kadar ikinci kolun eşleşmesini koru.

**Windows önizlemesi 0.1.2** · [Rust ve Tauri masaüstü](../desktop/README.md) Windows x64 üzerinde Python gerektirmiyor. [Önceki donanım ölçümleri](validation/windows-native-preview.md) 0.1.0 sürümüne ait. Aşağıdaki kaynak kurulumu yayımlanmış sürüm içindir. [0.1.2 kontrol raporunda](validation/windows-0.1.2.md) yerel paketlerin kapsamı yer alıyor. **Ayarlar** ekranında eski profil dosyalarını aktarabilir ve OSC portunu seçebilirsin.

**PS3 Move kollarınla havada çizim yap, çift kılıçla oyna ve hareket verilerini TouchDesigner’a gönder.**

[![ZIP indir](https://img.shields.io/badge/Download-ZIP-58ddcc)](https://github.com/cobanov/ps-move/archive/refs/heads/main.zip)
![Windows 11 x64](https://img.shields.io/badge/Windows_11-x64-3577ce)
![Python 3.12](https://img.shields.io/badge/Python-3.12-ffcf57?logo=python&logoColor=white)
[![MIT lisansı](https://img.shields.io/badge/License-MIT-e65894)](../LICENSE)

[**Kurulum**](#kurulum) · [Demoyu izle](https://psmove.cobanov.dev/#inside) · [Neon Hat oyna](https://psmove.cobanov.dev/play/) · [Kontroller](#kontroller) · [Araçlar](#araçlar) · [English](../README.md)

<a href="https://psmove.cobanov.dev/#inside"><img src="tracking.gif" alt="İki Move kolunun kaydedilmiş hareketleri ve bunlara karşılık gelen ivmeölçer ve jiroskop grafikleri" width="820"></a>

</div>

Başlamak için Bluetooth ile bağlanan tek bir kol yeterli. Bileğini çevirince ekrandaki 3B model de döner. Tetiği sıkarak basınç çubuğunu kontrol et, ardından küreye bir renk seç. Ellerinin uzaydaki konumunu da takip etmek için bir PlayStation Eye ekleyebilirsin.

**Kol zaten Windows ile eşleşti mi?** Move Studio kurmadan [Chrome veya Edge’de Neon Hat oyna](https://psmove.cobanov.dev/play/). USB kablosunu çıkar, PS’ye kısa bas, **Kol bağla** ile kumandayı seç ve bir saniye sabit tut. İkinci kılıç için **İkinci kolu bağla** ile aynı adımları tekrarla.

## Kurulum

Windows 11 Pro x64, Intel Wireless Bluetooth, iki adet birinci nesil **ZCM1** ve bir PS3 Eye ile denendi. Diğer Bluetooth adaptörleri ve kol modelleri henüz doğrulanmadı.

1. [ZIP dosyasını indir](https://github.com/cobanov/ps-move/archive/refs/heads/main.zip) ve yazma iznin olan bir klasöre çıkar. [Python 3.12 x64](https://www.python.org/downloads/windows/) kurarken Windows başlatıcısını da seç.
2. Ana klasörde `Setup.cmd` dosyasına çift tıkla ve kurulumun tamamlanmasını bekle.
3. Şarjı olan **tek bir kolu** Mini-USB **veri** kablosuyla bağla. `scripts\Pair.cmd` dosyasına sağ tıkla ve **Yönetici olarak çalıştır** seçeneğini seç. Ekranda kabloyu çıkarman istendiğinde USB’yi çıkar. Bağlanana kadar küçük PS tuşuna iki saniyede bir kısa bas. İkinci kol için tekrarla.
4. `Start.cmd` dosyasına çift tıkla. Bu adımda yönetici izni gerekmez. Pencere açılmazsa [Move Studio’yu aç](http://127.0.0.1:8765/). **Bluetooth** yazısını ve Hz değerini kontrol et. T’yi sıktığında tetik çubuğu dolmalı.

<details>
<summary>Kurulum ve eşleştirme neleri değiştiriyor?</summary>

Kurulum `.venv` klasörünü oluşturur, bağımlılıkların belirlenmiş sürümlerini yükler ve [PS Move API 4.0.12](https://github.com/thp/psmoveapi/releases/tag/4.0.12) paketinin sağlama toplamını doğrulayıp `vendor` klasörüne kurar. Sürücü yüklemez. Ek bir takip servisi gerekmez.

[Eşleştirme](https://psmoveapi.readthedocs.io/en/latest/pairing.html) bilgisayarın Bluetooth adresini kola yazar. Konsola dönmek için yeniden eşleştirmen gerekir. Araç, Windows’ta Move’a özgü HID yeniden bağlanma ayarı (`VirtuallyCabled`) için yönetici izni ister. Bluetooth görünürlüğünü ve gelen bağlantı ayarlarını geçici olarak değiştirebilir. Önceki ayarların geri yüklenip yüklenmediğini terminalden kontrol et.

</details>

## Neler yapabilirsin?

| [Air Paint](../examples/air-paint/README.md) | [Neon Hat](https://psmove.cobanov.dev/play/) |
| --- | --- |
| İki elinle havaya çiz. Her tetik bir fırçayı kontrol eder. Derinliği görmek için çizimi döndür. | Her bileğinle bir kılıcı yönet. Halka belirdiğinde küpü aynı renkteki kılıçla okun gösterdiği yönde kes. |
| <img src="air-paint.gif" alt="Turkuaz ve pembe çizgilerle kaydedilmiş çizimin tekrarı ve üç boyutlu dönüşü" width="400"> | <img src="neon-hat.gif" alt="İki kılıçla neon küplerin kesildiği bir oyun kaydı" width="400"> |
| [Kamerayı kur](#kamera-kurulumu). `examples\air-paint\Paint.cmd` dosyasını çalıştır veya TouchDesigner’da `examples/air-paint/AirPaint.toe` dosyasını açıp F1’e bas. | Tarayıcıda oyna veya [Studio’da Neon Hat’ı aç](http://127.0.0.1:8765/games/neon-hat/games.html). İstediğin kolu ya da **Çift kılıç** seçeneğini seç. |

## Kontroller

| Nerede | Tuş | İşlev |
| --- | --- | --- |
| Studio | **Recenter** veya 0,7 sn Start + Select | Yönü sıfırlar. Kolu dik tut, tuşları kendine çevir. |
| Studio | **Full** | Eğim dahil o anki duruşu dik konum olarak tanımlar. |
| Air Paint | T’yi basılı tut | O elle çizim yapar. Bıraktığında çizgi biter. |
| Air Paint | Kare / Çarpı | O elin son çizgisini geri alır / tüm çizgilerini siler. |
| Air Paint | Üçgen / Daire | Çizimin dönüşünü açıp kapatır / iki rengi birlikte `Pictures\Move Studio` klasörüne PNG ve JSON olarak kaydeder. |
| Neon Hat | MOVE | Hazırlığı başlatır. Her kılıcı kendi kolundaki MOVE ile merkezle. Oyun sırasında aynı tuş o eli yeniden merkezler. |
| Neon Hat | Start | Oyunu duraklatır veya sürdürür. |
| Kol | PS’yi yaklaşık 10 sn basılı tut | Kırmızı ışık sönünce kol kapanır. Yeniden bağlanmak için PS’ye kısa bas. |

## Araçlar

- **[Kontrol panelinde](http://127.0.0.1:8765/)** pili, tuşları, tetik basıncını, yönelimi ve ivmeölçer, jiroskop ve manyetometre grafiklerini görebilirsin. Buradan titreşimi deneyebilir ve kürelerin rengini değiştirebilirsin.
- **[OSC](OSC.md)** her kolun verisini UDP üzerinden `127.0.0.1:9000` adresine gönderir. İlk kolun tetiği için `/move/0/trigger`, ikinci kolun yönelimi için `/move/1/quat` adresini dene.
- **[TouchDesigner](../examples/touchdesigner/touchdesigner.py)** için betiği boş bir projede Text DAT içine yapıştırıp bir kez çalıştır. Air Paint aynı portu kullandığından önce bu alıcıyı kapat.
- **[Python](../src/bridge/client.py)** çalışan köprüden veri okur. `.venv\Scripts\python.exe -m src.bridge.client` komutunu çalıştır veya proje klasöründe aynı Python yorumlayıcısıyla aşağıdaki örneği dene.

```python
from src.bridge.client import state

for wand in state()["devices"]:
    sample = wand.get("data")
    if sample:
        print(wand["id"], sample["trigger"], sample.get("quat"))
```

Sürekli veri almak için `src.bridge.client.updates()` ile `async for` kullan. Paneli, WebSocket ve OSC bağlantılarını yerel bilgisayarla sınırlı tut.

## Bilmekte fayda var

- **USB önizlemesinde** küre ve titreşim çalışır. Canlı veri için Bluetooth ile bağlan. Kabloyu çıkardığında kırmızı ışık hiç yanmıyorsa kolu biraz daha şarj et.
- **Idle light** küreyi söndürür. Bluetooth üzerinden veri akışı devam eder. Masaüstü bağlantısını bırakmak için **Stop bridge** düğmesini kullan.
- **Tarayıcıda oyun** izninle [WebHID](https://developer.chrome.com/docs/capabilities/hid) kullanır. Oyun seçtiğin kolu yerel olarak okur ve yönelimi yaklaşık jiroskop katsayılarıyla hesaplar. İlk eşleştirme için USB gerekir. Listede kol yoksa Windows eşleştirmesini kontrol et ve cihaza özel erişim alan uygulamaları kapat. **Bağlantıyı kes** tarayıcının erişimini sonlandırır.
- **Bilgisayarı yeniden başlattığında** `Start.cmd` dosyasını bir kez çalıştır ve her kolun PS tuşuna kısa bas.

## Kamera kurulumu

Air Paint için PS Eye gerekir. Kamera kapalıyken paneli kullanabilir ve Neon Hat’ı **Yön** modunda oynayabilirsin.

1. PS Eye’ı doğrudan bilgisayara bağla. Aygıt Yöneticisi’ni kontrol et. Denediğimiz kurulumda iPi Soft WinUSB **yalnızca kamera arayüzünde** kullanılıyor (USB `1415:2000`, arayüz `00`). Mikrofon, Bluetooth adaptörü ve diğer USB cihazlarının ayarlarını değiştirme.
2. Visual Studio 2022 Build Tools ile **C++ ile masaüstü geliştirme** bileşenini ve Windows SDK’yı kur. **x64 Native Tools Command Prompt for VS 2022** içinde proje klasörüne girip `.\Setup.cmd --eye` komutunu çalıştır. Bu işlem [PS3EYEDriver](https://github.com/zelmon64/PS3EYEDriver/tree/c8d80a6f705c0a40887d60963991fc92c46530be) ve [libusb 1.0.30](https://github.com/libusb/libusb/releases/tag/v1.0.30) ile kamera araçlarını derler.
3. Kamerayı ekranın ortasına yakın bir noktada ellerine doğru çevir. Studio’da **PS Eye** düğmesine bas. Önizlemede kürelerin üst üste gelmemesine dikkat et.
4. Görünen bir kolu seç. Küreyi görüntünün ortasında, **lens ile kürenin merkezi arasında 50 cm** olacak şekilde tut. Alana `50` girip **Calibrate depth** düğmesine bas. İki kol aynı ölçeği kullanır. Lens ayarını değiştirirsen işlemi tekrarla.

<details>
<summary>Kamera görüntüsü yoksa veya fırça çizmiyorsa</summary>

Görüntü yoksa kamerayı kullanan diğer uygulamaları kapat, farklı bir doğrudan USB bağlantısı dene ve kamera araçlarının derlendiğini kontrol et. Çizim yapamıyorsan takip halkalarına ve iki tetik çubuğuna bak. Aynı anda tek bir tuval aç. Bağımsız uygulama WebSocket ile çalışır, TouchDesigner projesi UDP 9000 portunu dinler.

</details>

## Takip nasıl çalışıyor?

Kol, hareket verilerini Bluetooth üzerinden gönderir. Köprü, yönelimi dört bileşenli bir kuaterniyon (W, X, Y, Z) olarak hesaplar. Yön zamanla kayabilir. Tek bir ışıklı küreden konumu ölçebiliriz ancak kolun kendi ekseninde ne kadar döndüğünü anlayamayız.

Kamera, kürenin görüntüdeki boyutundan derinliği tahmin eder. Küreler örtüşür veya kadrajdan çıkarsa Studio son konumu soluk gösterir. Takip geri geldiğinde yeni konuma yumuşak geçiş yapar. Kendi projelerinde takip kesintilerinin yanlış çizgilere yol açmaması için [konum ve yönelim verisinin geçerliliğini kontrol et](OSC.md).

## Geliştirme

Kurulumdan sonra proje klasöründe aşağıdaki testleri çalıştır. JavaScript testleri Node.js gerektirir. Donanım ayrıca test edilir.

```powershell
.venv\Scripts\python.exe -B -m unittest discover -s tests
node tests/games.mjs
node tests/test-preview.mjs
```

Web sitesi, etkileşimli kol modeli ve Neon Hat derlemesi için [DESIGN.md](DESIGN.md) dosyasına bak.

## Lisans

Move Studio’nun özgün kodu [MIT](../LICENSE) lisanslıdır. Bağımlılıklar kendi lisanslarını korur. Windows çalışma zamanı ve kamera kitaplıkları ayrı indirilir. TouchDesigner’ı [Derivative](https://derivative.ca/) üzerinden edinebilirsin.

[Three.js](../ui/THREE-LICENSE.txt) · [Stageshow](../website/hero/kit/LICENSE) · [React ve paket bildirimleri](../website/public/hero/hero.js.LEGAL.txt) · [Geist](../website/public/fonts/geist-LICENSE.txt) · [Geist Mono](../website/public/fonts/geist-mono-LICENSE.txt)

Bağımsız bir topluluk projesidir. PlayStation ve PlayStation Move, Sony Interactive Entertainment’ın ticari markalarıdır.
