# Aşama 5 · Filo durumunu göstermek

## Yenileme

Tarayıcı beş saniyede bir tek istek yapıyor. Bu arada arama ve filtreler
yerinde kalıyor. Bir değişiklik sonraki turda görünür. SSE ile sunucu açık
HTTP bağlantısına olay gönderebilir. WebSocket iki yönde mesaj taşır.
Şimdilik ekrandan komut göndermediğim için düzenli GET yeterli.

## Liste ve uyumluluk

Offset belirli sayıda kaydı atlar. Bu sayede doğrudan istenen sayfaya
gidilebilir. Büyük offset veritabanına ek iş çıkarır ve araya silme girerse
kayıt atlanabilir. Cursor son görülen sıralama anahtarından devam eder.
Sık değişen uzun listelerde benzersiz id ile bu yöntemi tercih ederim.
Mevcut istemci Array.isArray ile kontrol yapıyor. Gövdeyi nesneye çevirmek
bu kontrolü bozar. Toplamı başlıktan okuyup tüm sayfaları id sırasıyla alıyorum.

## Kesintiler

İlk yanıtı beklemek, başarılı sorguda hiç kayıt gelmemesi ve sunucuya
erişememek farklı durumlar. Hata anında boş tabloyu gerçek sonuç gibi
göstermek vardiyadaki kişiyi yanıltır. API kayıt ve yaşam döngüsünün,
Redis bağlantı ve güncel ölçümlerin kaynağı. API yoksa kayıtsız sayısını,
Redis yoksa bağlantı sayılarını belirsiz bırakıyorum. İkisi de giderse
önceki tablo uyarıyla kalır.

## Ölçek ve demo

1000 cihazda her ekran her turda beş liste sayfası ve 1000 Redis hash okuması
gerektirir. Pipeline ağ turlarını azaltır. Önce yanıt süresini ve tarayıcıdaki
satır güncelleme maliyetini ölçer, çok izleyici varsa kısa süreli ortak
önbellek ve görünür satırlarla sınırlı çizim denerdim.

Beş dakikalık demoda önce özet ile kayıtsız cihazları, sonra aile filtresini
göster. SIM-0001 aramasını açık bırak. GET /devices?serialNumber=SIM-0001
ile id alıp PATCH /devices/{id} gövdesinde {"status":"MAINTENANCE"} gönder.
Bakımdayken bağlantının hâlâ online olduğunu göster. Simülatörü durdurup
offline geçişini izle. Son olarak API kesintisini ve geri dönüşü göster.
