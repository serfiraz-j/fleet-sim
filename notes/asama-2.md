# Aşama 2 — Araştırma notları

## MQTT LWT nedir?
LWT, MQTT istemcisi bağlantı kurarken broker'a kaydettirdiği son mesajdır. Ağ bağlantısı beklenmedik şekilde kesilirse ve broker bunu algılarsa, EMQX o mesajı cihaz adına yayımlar. Normal MQTT DISCONNECT işleminde LWT yayımlanmaz.

## Neden retained online/offline?
Son durumun broker tarafından saklanması, yeni abone olan bir status ekranının ilk mesajı beklemeden cihazın son bildirilen durumunu almasını sağlar. Retained durum kalıcı bir sağlık kontrolü değildir; bağlantı kopmaları broker'ın algılama süresine bağlıdır.

## Neden cihaz başına bağlantı?
LWT, MQTT bağlantısına özgüdür. Her cihazın ayrı clientId ve bağlantısı olması, bir cihazın beklenmedik kaybının diğer cihazlardan bağımsız `offline` durumuna dönüşmesini sağlar. Tek bağlantıyla 50 cihaz gönderilseydi bağlantı bazlı LWT cihazları ayıramazdı.

## 50 setInterval ve event loop
Node.js event loop zamanlayıcı callback'lerini sırayla çalıştırır; burada 50 hafif hesaplama / saniye genellikle düşük yüktür. `setInterval` gerçek zaman garantisi vermez; yoğun event loop sırasında gecikmeler olabilir. Başlangıç bağlantılarını rastgele küçük aralıklarla dağıttım.

## İdempotent seed
Aynı `npm run seed -- --devices 50` komutunu iki kez çalıştırınca sistemde aynı 50 cihaz bulunmalıdır. `201` yeni kayıt, `409` + `DUPLICATE_SERIAL_NUMBER` zaten kayıtlı kabul edilir. `400`, `500`, beklenmeyen 409 ve API erişim hataları hata sayılır.

## Uygulama kararları
- Telemetri: QoS 0. Online/offline: QoS 1 + retain.
- Beklenmedik kopmayı `client.stream.destroy()` ile simüle ediyorum; MQTT.js reconnectPeriod ile tekrar deniyor.
- Batarya tick başına azalıyor; %20 altı `lowBattery`; sıfırda normal kapanma.
- Alarm düşük olasılıkla tetikleniyor, ilgili değer kısa süre normal aralığın dışına çıkıyor, sonra toparlıyor.
- Hata durumunda offline durumunu sağlıklı yayınlamak her zaman mümkün değildir; böyle durumlarda LWT normal kapatma mesajının yerini alır.

## Mentor kontrolü için doğrulama
Automated unit testler: `npm test` (sınırlar, seri numaraları, pil/alarm, seed 201/409/400/500).

Gerçek EMQX ile 50 cihaz / 10 dakika testi, LWT ekran görüntüsü ve gerçek Device Management API ile iki seed çalıştırma çıktısı **yerel veya CI entegrasyon ortamında ayrıca üretilmelidir**. Bu notlar bunların yapıldığını iddia etmez.
