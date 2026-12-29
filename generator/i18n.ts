type Language = 'en' | 'tr';

// Keys match the static English labels in index.html. Inline links, code and
// icons keep their own nodes, including the spaces around them.
const translations: Readonly<Record<string, string>> = {
  'Interface language': 'Arayüz dili',
  'How to use': 'Nasıl kullanılır?',
  'Star on GitHub': 'GitHub’da yıldız ver',
  'Like your card?': 'Kartınızı beğendiniz mi?',
  'GitHub Profile Card Generator': 'GitHub Profil Kartı Oluşturucu',
  'Design a README card and keep it current with GitHub Actions.':
    'README kartınızı tasarlayın, GitHub Actions ile güncel tutun.',
  'Load a Code Statistics Analyzer report from this device':
    'Bu cihazdan bir Code Statistics Analyzer raporu yükleyin',
  'Import JSON': 'JSON içe aktar',
  'Download SVG': 'SVG indir',
  'GitHub username': 'GitHub kullanıcı adı',
  'Preview profile': 'Profili önizle',
  'Scan public code': 'Açık depoları tara',
  Cancel: 'İptal',
  'Set up automatic updates': 'Otomatik güncellemeyi kur',
  'Set up this workflow in': 'İş akışını kuracağınız depo',
  "It always counts the repository owner's projects.":
    'İş akışı her zaman depo sahibinin projelerini sayar.',
  'Open Actions secrets': 'Actions gizli anahtarlarını aç',

  Customize: 'Özelleştir',
  'Reset card settings': 'Kart ayarlarını sıfırla',
  Reset: 'Sıfırla',
  Template: 'Şablon',
  Classic: 'Klasik',
  Compact: 'Kompakt',
  Dashboard: 'Pano',
  Theme: 'Tema',
  'Card title': 'Kart başlığı',
  'Code statistics': 'Kod istatistikleri',
  'Card width': 'Kart genişliği',
  'Visible metrics': 'Gösterilecek bilgiler',
  'Lines of code': 'Kod satırı sayısı',
  Repositories: 'Depolar',
  'Source files': 'Kaynak dosyalar',
  Languages: 'Diller',
  'Language chart': 'Dil dağılımı',
  'Code growth': 'Kod artışı',
  'These settings apply to your workflow. The quick preview shows available profile totals.':
    'Bu ayarlar iş akışınız için geçerli. Hızlı önizleme profildeki mevcut toplamları gösterir.',
  'Include project credit': 'Proje imzası ekle',
  'Add a signature to the SVG and a project link to the README.':
    'SVG’ye imza, README’ye proje bağlantısı ekler.',

  'Live preview': 'Canlı önizleme',
  'Copy design link': 'Tasarım bağlantısını kopyala',
  'Copy a link with display settings and sample data only':
    'Yalnızca görünüm ayarları ve örnek verilerle açılan bağlantıyı kopyala',
  'Share design': 'Tasarımı paylaş',
  'Preview background': 'Önizleme arka planı',
  'Light background': 'Açık arka plan',
  'Dark background': 'Koyu arka plan',
  'Expand preview': 'Önizlemeyi büyüt',
  'Use my stats': 'Verilerimi kullan',
  'Use sample': 'Örneğe dön',
  'Embed code': 'Ekleme kodu',
  'Embed format': 'Ekleme biçimi',
  Copy: 'Kopyala',
  'For automatic updates, choose GitHub Actions. Use this Markdown only for a manually saved SVG.':
    'Otomatik güncelleme için GitHub Actions’ı seçin. Bu Markdown kodunu yalnızca SVG’yi elle kaydediyorsanız kullanın.',
  'Save the SVG as': 'SVG dosyasını deponuzda',
  'in your repository, then paste this line into your README.':
    'yoluna kaydedin. Ardından bu satırı README dosyanıza yapıştırın.',

  'Update frequency': 'Güncelleme sıklığı',
  'Every 12 hours': '12 saatte bir',
  Daily: 'Her gün',
  Weekly: 'Haftada bir',
  'Next scheduled run': 'Sonraki güncelleme',
  'Include private repositories': 'Özel depoları dahil et',
  'Publish aggregate statistics only': 'Yalnızca toplu istatistikleri yayımlayın',
  'Create a fine-grained token for your personal account. Select only the repositories you want to count and allow read-only Contents and Metadata.':
    'Kişisel hesabınız için bir erişim anahtarı (fine-grained token) oluşturun. Yalnızca saymak istediğiniz depoları seçin. Contents ve Metadata için sadece okuma izni verin.',
  'In your profile repository, open Settings → Secrets and variables → Actions → New repository secret.':
    'Profil deponuzda Settings → Secrets and variables → Actions → New repository secret yolunu izleyin.',
  'Save the token as': 'Anahtarı kaydederken kullanacağınız ad',
  'Never paste it into this page or your workflow.':
    'Anahtarı bu sayfaya veya iş akışınıza asla yapıştırmayın.',
  'Without the secret, only public projects count. With it, up to 100 active personal private repositories are added, ranked by code lines. Forks and organizations are excluded.':
    'Anahtar yoksa yalnızca herkese açık projeler sayılır. Anahtar varsa kişisel hesabınızdaki erişim verdiğiniz etkin özel depolar kod satırı sayısına göre sıralanır. İlk 100 depo toplama eklenir. Fork’lar ve kuruluş depoları kapsam dışıdır.',
  'Totals and language shares become public. This workflow updates only the SVG. It does not write a README or history. An invalid token stops the update.':
    'Toplamlar ve dil oranları herkese açık olur. Bu iş akışı yalnızca SVG’yi günceller. README’ye veya ölçüm geçmişine yazmaz. Geçersiz anahtar güncellemeyi durdurur.',
  'Create a token on GitHub': 'GitHub’da anahtar oluştur',
  'Replace any existing card link with these two markers in README.md. The workflow saves public history even if the chart is hidden.':
    'Bu iki işareti README.md dosyanıza ekleyin. Kart bağlantısı varsa yerine bu işaretleri koyun. Grafiği gizleseniz de ölçüm geçmişi herkese açık olarak kaydedilir.',
  'Paste this image link into your README. Remove any older workflow that writes the same card.':
    'Bu görsel bağlantısını README dosyanıza yapıştırın. Aynı kartı güncelleyen eski bir iş akışı varsa kaldırın.',
  'Save the workflow in your profile repository at': 'İş akışını profil deponuzda',
  '. Run it once from the Actions tab.':
    ' yoluna kaydedin. Actions sekmesinden bir kez çalıştırın.',
  'Copy workflow': 'İş akışını kopyala',
  'Download YAML': 'YAML indir',

  Close: 'Kapat',
  'Use your own statistics': 'Kendi istatistiklerinizi kullanın',
  'Use a public profile for a quick preview. For full source counts, run the workflow on GitHub or import a local report.':
    'Hızlı önizleme için herkese açık bir profil seçin. Kaynak kodun tamamını ölçmek için GitHub’da iş akışını çalıştırın veya yerel bir rapor yükleyin.',
  '(optional)': '(isteğe bağlı)',
  'Typing only personalizes the setup. Preview sends the username to GitHub.':
    'Yazdığınız ad kurulum adımlarını kişiselleştirir. Kullanıcı adı, önizlemeyi başlattığınızda GitHub’a gönderilir.',
  'Use a GitHub username of up to 39 letters, numbers or single hyphens between them.':
    'GitHub kullanıcı adı en fazla 39 karakter olabilir. Harf ve rakamların arasına tek tire koyabilirsiniz.',
  'Automatic updates': 'Otomatik güncellemeler',
  'Choose an update frequency and repository access under GitHub Actions. Copy the README snippet and save the workflow in':
    'GitHub Actions bölümünde güncelleme sıklığını ve depo erişimini seçin. README kodunu kopyalayın. İş akışını kaydedeceğiniz yer',
  'By default, the workflow counts public projects weekly. Select private repositories to see the secret setup guide.':
    'Varsayılan olarak herkese açık projeler haftada bir sayılır. Anahtar kurulumunu görmek için özel depoları dahil edin.',
  'Show workflow setup': 'İş akışı kurulumunu göster',
  'Preview a local report': 'Yerel bir raporu önizleyin',
  'With Node.js 26 and Git, run the command from the': 'Node.js 26 ve Git kuruluysa komutu',
  'analyzer checkout': 'analiz aracının kök dizininde çalıştırın',
  'Replace every': 'Komuttaki her',
  'with your lowercase username.': 'ifadesini küçük harfli kullanıcı adınızla değiştirin.',
  Import: 'İçe aktarılacak dosya',
  'Keep the history file for future scans': 'Sonraki taramalar için saklamanız gereken dosya',
  'Only complete public or local reports up to 2 MiB are accepted. Reports stay on this device.':
    'Herkese açık veya yerel raporları yükleyebilirsiniz. Rapor eksiksiz ve en fazla 2 MiB olmalıdır. Veriler bu cihazda kalır.',
  'Expanded card preview': 'Büyütülmüş kart önizlemesi',
  'Copy manually': 'Elle kopyala',
  'Automatic copying is unavailable here. Copy the selected text.':
    'Burada otomatik kopyalama kullanılamıyor. Seçili metni kopyalayın.',
  'Text to copy': 'Kopyalanacak metin',
};

let current: Language = 'en';

export function isTurkish(): boolean {
  return current === 'tr';
}

export function t(english: string, turkish: string): string {
  return isTurkish() ? turkish : english;
}

// Take one snapshot before the app renders reports, messages or profile details.
// Later language switches only update the original static nodes.
function staticLabels() {
  const labels: { node: Node; en: string; tr: string }[] = [];
  function remember(node: Node | null) {
    const en = node?.nodeValue;
    if (!node || !en) return;
    const key = en.trim();
    if (!Object.hasOwn(translations, key)) return;
    const tr = translations[key];
    if (tr) labels.push({ node, en, tr: en.replace(key, () => tr) });
  }
  for (const el of document.body.querySelectorAll('*')) {
    if (
      el.closest(
        'script, style, noscript, svg, code, #themes, #data-label, #repo-label, #lookup-info',
      )
    )
      continue;
    for (const name of ['aria-label', 'title', 'placeholder']) remember(el.getAttributeNode(name));
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) remember(node);
    }
  }
  return labels;
}

let labels: ReturnType<typeof staticLabels> | undefined;

export function setLanguage(language: Language): void {
  labels ??= staticLabels();
  current = language;
  document.documentElement.lang = language;
  document.title = `${t('GitHub Profile Card Generator', 'GitHub Profil Kartı Oluşturucu')} · Code Statistics Analyzer`;
  for (const label of labels) label.node.nodeValue = label[language];
  for (const code of ['en', 'tr']) {
    document.getElementById(code)?.setAttribute('aria-pressed', String(code === language));
  }
}
