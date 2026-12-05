# Osmaniye Butik Otel — Yönetim paneli

Yönetim paneli: [osmaniyebutikotel.com/admin/](https://osmaniyebutikotel.com/admin/).

## Site sahibinin ilk girişi

Panel, PHP 8.3+, PDO SQLite, Argon2id ve HTTPS gerektirir. Sunucuda SQLite dosyası web kökünün dışındaki özel dizinde tutulur. Dizin gerektiğinde mutlak `HOTEL_ADMIN_DATA` ayarıyla değiştirilebilir; CLI ve web işlemleri aynı konumu kullanmalıdır.

İlk girişte **Şifre belirle** düğmesi, kayıtlı otel e-posta adresine 15 dakika geçerli tek kullanımlık bağlantı gönderir. Şifre oluşturulduktan sonra giriş ekranında bu düğmenin yerini **Şifremi unuttum** alır. Bu düğme aynı adrese yeni bir şifre belirleme bağlantısı gönderir.

Site sahibi bağlantıyı açar, kendine ait güçlü şifreyi iki kez girer ve ardından **osmaniyebutikotel** kullanıcı adıyla oturum açar. Şifre sohbetten paylaşılmaz. Paneldeki **Şifre** alanından mevcut şifreyle değişiklik yapılabilir. E-posta çalışmıyorsa yetkili sunucu operatörü, yayımlanan web kökünden `php admin/index.php setup` veya kurulu hesap için `php admin/index.php recover` komutuyla bağlantı oluşturabilir. Komut çıktısını yalnızca otel sahibine güvenli yoldan iletin.

## İçeriği değiştirme

1. Sol menüde düzenlemek istediğiniz bölümü açın ve **Taslağı kaydet** düğmesine basın.
2. **Önizleme** bölümünde masaüstü ve mobil görünümü kontrol edin. Önizlemedeki desteklenen metne tıklamak düzenleme alanını seçer.
3. Ziyaretçilerin yeni içeriği görmesi için **Taslağı yayımla** işlemini ayrıca onaylayın.
4. Önceki yayımlanmış içeriğe dönmek için **Sürüm geçmişi** bölümünü kullanın.

## Envanter ve doğrulama kapsamı

| Mevcut özellik | Panel bağlantısı ve durum |
| --- | --- |
| Başlık, tanıtım metni, ana görsel, video başlığı, alt bilgi | **Ana sayfa** bölümünden metinleri ve ana görseli değiştirin. |
| Otel ve salon kartları, fotoğraf galerileri ve tanıtım videosu | **Ana sayfa** bölümünden kart ve galeri başlıklarını düzenleyin. **Galeriler** bölümünden fotoğraf ekleyin, değiştirin, sıralayın veya kaldırın. Video bu bölümden değiştirilebilir. |
| Ana menü | **Menü** bölümünden dört öğenin etiketini, hedefini, sırasını ve görünürlüğünü düzenleyin. |
| İletişim, konum, iki telefon, e-posta | **İletişim** bölümündeki bilgiler sitedeki ilgili tüm bağlantılara uygulanır. |
| Ana ve sabit arama, WhatsApp ve konum çubukları | **Butonlar** bölümünde başlıkları, **İletişim** bölümünde numaraları, hazır WhatsApp mesajını ve harita bağlantısını düzenleyin. |
| Sayfa başlığı ve açıklaması | **SEO** bölümünden düzenleyin. Ziyaretçi sayfası kayıtlı değerleri tarayıcıda uygular. |

Yüklemeler, taslağı kaydedip yayımladığınızda ziyaretçilere gösterilir. Fotoğraflar JPEG, PNG veya WebP, tanıtım videosu tarayıcının oynatabildiği MP4 biçiminde olmalıdır. En geniş uyumluluk için H.264 video ve AAC ses kullanın. Panel, sunucunun uyguladığı dosya boyutu sınırını gösterir. Galerilerden kaldırılan dosyalar önceki sürümlerin geri yüklenebilmesi için özel dizinde saklanır.

## PHP medya ayarları

- PHP kullanıcısı, web kökü dışındaki mutlak `HOTEL_ADMIN_DATA` dizinine yazabilmelidir. Panel ilk yüklemede `media` alt dizinini oluşturur. Linux’ta özel dizin ve `media` için `0700`, medya dosyaları için `0600` kullanın. SQLite dosyasıyla birlikte `media` alt dizinini de yedekleyin.
- Fotoğraf üst sınırı 12 MiB, video üst sınırı 200 MiB. Bu sınırları kullanabilmek için sitenin PHP yapılandırmasında (cPanel **MultiPHP INI Editor** veya sitenin `php.ini` / `.user.ini` dosyası) `fileinfo` uzantısını etkinleştirin, `upload_max_filesize = 200M` ve `post_max_size = 210M` ayarlarını uygulayın. Varsa web sunucusunun istek gövdesi sınırı da en az `210M` olmalıdır. Daha düşük PHP sınırları geçerliyse paneldeki değer buna göre düşer.

Yerel entegrasyon testi `node test-admin.mjs` komutuyla çalışır. Windows PHP dağıtımında gerekirse `-d extension_dir=... -d extension=pdo_sqlite -d extension=fileinfo` parametrelerini ekleyin. Chrome kontrollerini de çalıştırmak için `HOTEL_BROWSER_CHECK=1` ayarlayın. İsteğe bağlı `HOTEL_CHROME_PATH` ile Chrome yürütücüsünün yolunu, `HOTEL_SCREENSHOTS` ile ekran görüntüleri için mevcut bir dizini belirtebilirsiniz. Test kendi geçici veritabanını kullanır.
