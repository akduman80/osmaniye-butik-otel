# Osmaniye Butik Otel — Yönetim paneli

Bu kılavuz yerel geliştirme sürümünü anlatır. Canlı sitede panel etkinleştirilmemiştir.

## Site sahibinin ilk girişi

Panel, PHP 8.3+, PDO SQLite, Argon2id ve HTTPS gerektirir. Sunucuda SQLite dosyası web kökünün dışındaki özel dizinde tutulur. Dizin gerektiğinde mutlak `HOTEL_ADMIN_DATA` ayarıyla değiştirilebilir; CLI ve web işlemleri aynı konumu kullanmalıdır.

Yetkili sunucu operatörü, dağıtılan web kökünden `php admin/index.php setup` komutuyla 15 dakikalık tek kullanımlık bağlantı oluşturur. Bu komut kurulu hesapta çalışmaz. Bağlantıyı yalnız otel sahibine güvenli yoldan iletin; komutun çıktısını ortak kayıtlara yapıştırmayın.

Site sahibi bağlantıyı açar, kendine ait güçlü şifreyi iki kez girer ve ardından **osmaniyebutikotel** kullanıcı adıyla oturum açar. Şifre sohbetten paylaşılmaz. Şifre unutulursa yetkili operatör `php admin/index.php recover` ile yeni bir kurtarma bağlantısı üretir. Paneldeki **Şifre** alanından mevcut şifreyle değişiklik yapılabilir.

## İçeriği değiştirme

1. **İçerik** bölümünden alanları düzenleyin ve **Taslağı kaydet** düğmesine basın.
2. **Önizleme** bölümünde masaüstü ve mobil görünümü kontrol edin. Önizlemedeki desteklenen metne tıklamak düzenleme alanını seçer.
3. Ziyaretçilerin yeni içeriği görmesi için **Taslağı yayımla** işlemini ayrıca onaylayın.
4. Önceki yayımlanmış içeriğe dönmek için **Sürüm geçmişi** bölümünü kullanın.

## Envanter ve doğrulama kapsamı

| Mevcut özellik | Panel bağlantısı ve durum |
| --- | --- |
| Başlık, tanıtım metni, video başlığı, alt bilgi | İçerik > Ana sayfa. Metin düzenlenebilir; video değiştirme yok. |
| Otel ve salon kartları; fotoğraf galeri ve büyük görüntüleme | İçerik > Galeriler. Kart ve galeri başlıkları düzenlenebilir; mevcut dört fotoğraf ve galeri davranışları korunur. |
| Ana menü | İçerik > Menü. Dört mevcut öğenin etiketi düzenlenebilir; yeni sayfa ve alt menü yok. |
| İletişim, konum, iki telefon, e-posta | İçerik > İletişim. Aynı değerler ilgili mevcut bağlantılara uygulanır. |
| Ana ve sabit arama/WhatsApp/konum çubukları | İçerik > Butonlar ve İletişim. Başlıklar, numaralar ve harita bağlantısı düzenlenebilir. |
| WhatsApp üzerinden görüşme | Hazır mesaj eklenebilir. Kaynakta rezervasyon API’si, form veya takvim bulunmadı. |
| Sayfa başlığı ve açıklaması | İçerik > SEO; tarayıcıda uygulanır. Sunucu tarafı SEO, site haritası ve analiz entegrasyonu yok. |

Yerel entegrasyon testi: `node test-admin.mjs`. Windows PHP dağıtımında gerekirse `-d extension_dir=... -d extension=pdo_sqlite` parametrelerini ekleyin. Test kendi geçici veritabanını kullanır.

Medya kütüphanesi, oda/rezervasyon kayıtları, bölüm ekleme ve sürükle-bırak, tasarım araçları, 2FA, günlük otomatik yedek, tam işlem günlüğü ve kapsamlı tarayıcı doğrulaması bu sürümde yoktur.
