# GitHub profiliniz için Code Statistics Analyzer

[![Create Your Card — Kartını oluştur](examples/create-your-card.svg)](https://cihatkocak.github.io/Code-Statistics-Analyzer/ "GitHub Profil Kartı Oluşturucu’yu aç")

[English](README.md) · **Türkçe** · [Yol haritası](ROADMAP.md)

[![Linux, Windows ve macOS testleri](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/ci.yml/badge.svg)](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/ci.yml)
[![npm CLI sürümü](https://img.shields.io/npm/v/code-statistics-analyzer?logo=npm&logoColor=white&color=cb3837)](https://www.npmjs.com/package/code-statistics-analyzer)
[![GitHub Marketplace Action sürümü](https://img.shields.io/github/v/release/CihatKOCAK/code-statistics-analyzer-action?label=GitHub%20Marketplace&logo=github&color=2ea44f)](https://github.com/marketplace/actions/code-statistics-analyzer)

GitHub profilinizde kaynak kod satırı sayısını, dil dağılımını ve zaman
içindeki değişimi bir SVG kartıyla gösterin. GitHub Actions kartı otomatik
güncelleyebilir. Kartı [komut satırından](#npm-ve-cli) da oluşturabilirsiniz.

![32 repoda 128.640 satır kodu, dil dağılımını ve 12 haftalık değişimi gösteren örnek kart](examples/dashboard-ocean.svg)

⭐ Kartı beğendiyseniz [GitHub’da projeye yıldız verebilirsiniz](https://github.com/CihatKOCAK/Code-Statistics-Analyzer).

## Kartı profilinize ekleyin

<details>
<summary>Örnek verilerle 21 saniyelik kurulum demosunu izleyin</summary>

![Forest temasını ve Compact şablonunu seçin, dosya sayısını gizleyin, tasarımı paylaşın ve GitHub Actions ile haftalık güncellemeyi ayarlayın](assets/generator-demo.gif)

</details>

GitHub'da `KULLANICI_ADI/KULLANICI_ADI` biçimindeki herkese açık profil
reponuz için aşağıdaki iş akışlarından **birini** seçin. Bilgisayarınıza
npm kurmanız gerekmez. Mevcut bir iş akışına eklemek için
[Marketplace adımını](#github-marketplace) kullanabilirsiniz.

| İş akışı | Kapsam | Güncelleme zamanı |
| --- | --- | --- |
| [Haftalık kart ve büyüme grafiği](examples/profile-workflow.yml) | Herkese açık repolar, README ve herkese açık ölçüm geçmişi | Pazartesi 06.23 TSİ |
| [Günlük kart](examples/accessible-profile-workflow.yml) | Herkese açık repolar ve isteğe bağlı özel repolar. Yalnızca SVG güncellenir. | Her gün 06.23 TSİ |

1. Profilinizin `README.md` dosyasında kartın görüneceği yere seçiminize
   uygun satırları ekleyin. Kod bloğu işaretlerini kopyalamayın.

   **Haftalık kart** için aşağıdaki iki işareti yalnızca bir kez kullanın.

   ```md
   <!-- CODE-STATS:START -->
   <!-- CODE-STATS:END -->
   ```

   **Günlük kart** için doğrudan görsel bağlantısını kullanın.

   ```md
   ![Kod istatistikleri](./profile/code-stats.svg)
   ```

2. Seçtiğiniz iş akışını profil reponuzun varsayılan dalında
   `.github/workflows/code-statistics.yml` olarak kaydedin.
3. **Actions → Update Code Statistics → Run workflow** ile ilk taramayı başlatın.
   Herkese açık repolar için kişisel erişim anahtarı gerekmez.

İlk ölçüm başlangıç değerini belirler. Haftalık kartta grafik farklı bir
günde yapılan ikinci ölçümle başlar. Yeterli geçmiş oluştuğunda haftalık
ve aylık farklar görünür.

### GitHub Marketplace

Herkese açık repolarınızdan kart oluşturmak için aşağıdaki adımı
`contents: read` izni olan bir işin `steps:` bölümüne ekleyin.
Örnek, [Marketplace’teki Action’ı](https://github.com/marketplace/actions/code-statistics-analyzer)
[v3.0.0 sürümünün](https://github.com/CihatKOCAK/code-statistics-analyzer-action/releases/tag/v3.0.0)
tam commit SHA’sına sabitler.

```yaml
- uses: CihatKOCAK/code-statistics-analyzer-action@69c838cb5fb84a7bf033b81cad3996b0f22d994b # v3.0.0
  id: statistics
  with:
    username: ${{ github.repository_owner }}
    token: ${{ github.token }}
    output: profile/code-stats.svg
```

Bu adım SVG’yi yalnızca işin çalıştığı makinede oluşturur. Kartı profil
reponuza otomatik kaydetmek için [tam iş akışlarından birini](#kartı-profilinize-ekleyin)
kullanın.

Kart oluşturucu ve örnekler ana repodaki Action’ı kullanır. Marketplace
sürümüne geçmek için `id: statistics` adımında yalnızca `uses:` değerini
yukarıdakiyle değiştirin. Mevcut girdileri ve ayrı `publish` işini koruyun.

## Özel repoları dahil edin

Günlük kart için kişisel hesabınızda süreli bir **fine-grained personal
access token** oluşturun. **Only select repositories** ile repoları seçin.
**Contents** ve **Metadata** için yalnızca okuma izni verin. Profil
reponuzda **Settings → Secrets and variables → Actions → New repository
secret** yolunu izleyerek anahtarı `CSA_PRIVATE_TOKEN` adıyla kaydedin.

Günlük örnek `private-scope: accessible` kullanır. Anahtar yoksa yalnızca
herkese açık repolar sayılır. Anahtar varsa erişim verdiğiniz uygun özel
repolar kaynak satırı sayısına göre sıralanır. **İlk 100 repo** toplama
eklenir. Fork'lar, arşivlenmiş veya devre dışı özel repolar ve
organizasyon repoları bu seçime girmez. Geçersiz anahtarda son kart korunur.

Kartta özel repo adları ve kaynak kodu yer almaz. Toplamlar ve dil oranları
özel projelerdeki değişimleri açığa çıkarabilir. Anahtarı ve özel repo
adlarını Git'e, komut satırına veya günlüklere yazmayın.

Komut satırında `--include-private` ile varsayılan kapsam `selected` olur.
Bu kapsam, anahtara ek olarak `CSA_PRIVATE_REPOSITORIES` içinde virgülle
ayrılmış 1–100 repo adı gerektirir. `--private-scope accessible` seçerseniz
ad listesini boş bırakın. Özel toplamları dosyaya yazmayı veya yönlendirmeyi
onaylıyorsanız `--allow-private-stats` ekleyin. [Ayrıntılı ayarlar](docs/action.md#selected-private-repositories)

## npm ve CLI

CLI v3 için Linux, macOS veya Windows’ta (x64 ya da arm64) Node.js 26
veya üzeri, npm, Git ve `tar` gerekir. Node.js 24 kullanıyorsanız geçiş
yapana kadar [önceki CLI sürümünü](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/tree/v2.0.0#cli)
kullanabilirsiniz. [npm paketini](https://www.npmjs.com/package/code-statistics-analyzer)
denemek için bir Git reposunun kök dizininde çalıştırın.

```sh
npx --yes code-statistics-analyzer@3.0.0 scan . --format text
```

Düzenli kullanım için `csa` komutunu kurup aynı taramayı çalıştırın.

```sh
npm install --global code-statistics-analyzer
csa --help
csa scan . --format text
```

Yerel tarama son commit’i ölçer. Henüz commit edilmemiş değişiklikler
sayıma girmez. Bu projenin kaynak kodunu indirdiyseniz proje dizininde
`csa` yerine `node dist/cli.js` de kullanabilirsiniz.

Yerel reponuz için bir SVG kartı oluşturmak isterseniz şu komutu çalıştırın.

```sh
csa scan . --format svg --theme ocean --template dashboard --output profile/code-stats.svg
```

## Kartı yerelde tasarlayın

Node.js 26, npm, Git ve `tar` kurulu bir bilgisayarda bu projenin kök
dizininden çalıştırın.

```sh
npm ci --ignore-scripts
npm run generator
```

`build/profile-card-generator.html` dosyasını tarayıcıda çevrimdışı açın.
Arayüz ve kurulum rehberi için **TR** veya **EN** seçin. Tarayıcı yalnızca
dil tercihinizi kaydeder. Tam tarama kartındaki ölçüt adları CLI ve GitHub
Action ile uyumlu olarak İngilizce kalır. Altı tema ve üç şablonu örnek
verilerle deneyebilir, **SVG indir** ile ekrandaki kartı kaydedebilirsiniz.

GitHub Pages sürümünü yerelde denemek için `npm run pages:preview` komutunu
çalıştırıp [önizlemeyi](http://127.0.0.1:4173/Code-Statistics-Analyzer/) açın.
`npm run pages`, `build/pages/` altında `index.html`, bağlantı paylaşımlarında
kullanılan `social-preview.png` ve boş bir `.nojekyll` dosyası oluşturur.
Bu komutlar siteyi yayımlamaz.

### Kullanıcı adıyla önizleme

Kişisel GitHub kullanıcı adınızı yazdığınızda depo bağlantıları ve CLI komutu
yerelde hazırlanır. Yazarken GitHub’a istek gönderilmez.

- **Profili önizle** kullanıcı adını GitHub API’sine kimlik bilgisi olmadan
  gönderir. Profil deponuzdaki `profile/code-stats.svg` uyumluysa **Yayımlanan
  kart** son paylaşılan toplamları gösterir. Bunlara özel depo katkıları
  dahil olabilir. Kod sayısı okunamıyorsa **GitHub profili** açık depo,
  takipçi, takip edilen hesap ve açık gist sayılarını gösterir. Depo boyutundan
  satır tahmini yapılmaz.
- **Açık depoları tara** yalnızca `npm run pages:preview` ile açılan yerel
  sürümde kullanılabilir. Uygun herkese açık depolar indirilir ve Git ile
  scc kullanılarak bilgisayarınızda ölçülür. Tarama en fazla beş dakika
  sürer. **İptal** ile durdurabilirsiniz. Statik Pages sürümünde yeni bir
  sayım için GitHub Actions kurabilir veya bir rapor açabilirsiniz.
- **JSON içe aktar** çevrimdışı da çalışır. Raporunuz tarayıcıda kalır.

### Otomatik güncelleme

Önizlemeden **Otomatik güncellemeyi kur** düğmesine basın veya **GitHub
Actions** bölümünü açın. **12 saatte bir** (03:23 ve 15:23 UTC), **Her gün**
(03:23 UTC) ve **Haftada bir** (varsayılan, pazartesi 03:23 UTC) arasından
seçin. Ekranda bir sonraki planlanan saat görünür. Çalışma daha geç başlayabilir.

Varsayılan iş akışı README işaretlerini kullanır ve grafiği gizleseniz de
herkese açık ölçüm geçmişini kaydeder. **Özel depoları dahil et** seçeneği
kurulum rehberini açar. Bu modda README’ye görsel bağlantısı ekleyin.
İş akışı yalnızca SVG’yi günceller. `CSA_PRIVATE_TOKEN` değerini GitHub’da
Actions secret olarak saklayın. Anahtarı bu sayfaya girmeyin. Anahtar yoksa
yalnızca açık projeler sayılır. Geçersiz anahtar güncellemeyi durdurur.

README kodunu kopyalayın, indirdiğiniz YAML dosyasını inceleyin ve profil
deponuzda `.github/workflows/code-statistics.yml` yoluna kaydedin. **Actions**
sekmesinden bir kez çalıştırın. İş akışı her zaman depo sahibinin projelerini
sayar. Hızlı önizleme mevcut toplamları, iş akışı ise seçtiğiniz ölçütleri kullanır.

### Tasarımı paylaşma ve rapor yükleme

Yerel web önizlemesindeki **Tasarımı paylaş** ile tema, şablon, genişlik,
ölçütler ve proje bağlantısı tercihini kopyalayabilirsiniz. Bağlantı örnek
verilerle açılır. Başlık, kullanıcı adı, güncelleme sıklığı, özel depo ayarı
ve rapor içeriği paylaşılmaz.
Yerel önizleme bağlantısı yalnızca kendi bilgisayarınızda çalışır.
Kartın altına projeye yönlendiren bir bağlantı eklemek isterseniz
**Proje imzası ekle** seçeneğini işaretleyin.

**Verilerimi kullan** alanına kullanıcı adınızı girince her hesap için ayrı
rapor ve geçmiş dosyaları kullanan bir komut alırsınız. [npm paketini
kurduysanız](#npm-ve-cli) komutun başındaki `node dist/cli.js` yerine
`csa` yazın. Aşağıdaki örnekte üç yerde geçen `octocat` yerine kullanıcı
adınızı küçük harflerle yazın.

```sh
csa github --username octocat --format json --history history-octocat.json --output report-octocat.json
```

**JSON içe aktar** ile `report-octocat.json` dosyasını açın. Sonraki ölçümler
için `history-octocat.json` dosyasını saklayın. Önceki ölçümleri korumak
için ilk taramadan önce o hesaba ait `history.json` dosyasının adını güncelleyin.
Varsa mevcut geçmiş dosyasının üzerine yazmayın.

Önizleme, en fazla 2 MiB boyutunda, eksiksiz yerel veya herkese açık
raporları kabul eder. Özel repo içeren raporlar reddedilir. Veriler
tarayıcıda kalır.

## Sayımı ve kişisel katkınızı inceleyin

Profil toplamı, repolarınızın varsayılan dalındaki **tüm katkı sahiplerinin**
kodunu kapsar. Testler dahildir. Yorumlar ve boş satırlar ayrı sayılır.
Bağımlılıklar, derleme çıktıları ve üretilen dosyalar için
[filtreler uygulanır](docs/measurement.md). Yerel bir reponun son commit'ini
ölçmek için yolunu belirtin.

```sh
csa scan ../projem --format text
```

İlk sayımda araç, `scc` arşivini indirip doğrular. Çevrimdışı tarama için
`CSA_SCC_ARCHIVE` değişkenine işletim sisteminize ve işlemcinize uygun
[sürüm arşivinin](https://github.com/boyter/scc/releases/tag/v4.1.0) yolunu verin.

Topluluk projelerinde kişisel katkınızı ölçmek için yalnızca seçtiğiniz
**tam geçmişe sahip yerel klonların** yollarını verin. Bash örneğindeki
adresi Git commit'lerinizde kullandığınız e-posta adresiyle değiştirin.
Birden çok adresi virgülle ayırabilirsiniz.

```sh
CSA_AUTHOR_EMAILS=dev@example.com csa contributions ../topluluk --format json
```

`git blame`, mevcut `HEAD` sürümündeki her satırı son değiştiren yazarı
belirler. Silinen satırlar sayılmaz. `scc` kod satırlarını dosya bazında
saydığı için ortak dosyalarda size ait satırların kaçının kod, kaçının
yorum olduğu her zaman belirlenemez. JSON'daki `code.minimum` ve `code.maximum`
olası kod satırı sayısının alt ve üst sınırlarını gösterir. Bu ölçüm
profil toplamına eklenmez.

[Yeni Action seçenekleri](docs/action.md#community-contributions) ile en fazla
10 açık topluluk deposunu tek tek seçebilirsiniz. Git yazar adreslerinizi
`CSA_AUTHOR_EMAILS` adlı Actions sırrında saklayın. Zamanlanmış iş akışı
katkıları kartta ayrı gösterir. Kişisel depo toplamı ve büyüme grafiği aynı
kalır. Topluluk özetini paylaşmak istiyorsanız oluşturulan iş akışının tarama
adımına bu iki girdiyi ekleyin.

## Testleri çalıştırın

[CI](.github/workflows/ci.yml) Linux, Windows ve macOS Intel üzerinde
Node.js 26 kullanır. Linux’ta ayrıca [GitHub Action’ın kendi çalışma
ortamı](docs/action.md#building-and-reviewing-a-release-candidate) doğrulanır.

`npm test` birim ve entegrasyon testlerini, `npm run test:coverage` aynı
testleri kapsam raporuyla çalıştırır. Raporu `coverage/index.html` içinde
açabilirsiniz. Tarayıcı testleri için önce `npm run browser:install`, sonra
`npm run test:browser` çalıştırın. Playwright yerel siteyi masaüstü ve mobil
Chromium boyutlarında dener. `npm run benchmark:cache` sekiz örnek repoda
önbellek kullanımını ve iki ölçümün eşitliğini denetler.

[Katkı rehberi](CONTRIBUTING.md) · [Erişilebilirlik](ACCESSIBILITY.md) · [Güvenlik bildirimi](SECURITY.md)
