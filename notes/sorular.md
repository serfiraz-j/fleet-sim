# Aşama 3 — Mentora sorulacaklar

Profil geliştirmesine başlamadan önce aşağıdaki bilgilerin paylaşılması gerekiyor:

1. Bioxy ventilatörü ve Bioguard taşıma konteyneri için hassas alanları çıkarılmış gerçek telemetri ve status payload örnekleri/şemaları.
2. İki cihaz ailesinin MQTT topic adlandırma kuralları (telemetry, status ve alarm ayrı topic'lerdeyse bunlar da).
3. Ventilatör metriklerinin birimleri, kabul edilen normal değer aralıkları ve alarm eşikleri.
4. Konteynerin sıcaklık birimi, normal sıcaklık aralığı, alarm eşikleri ve taşıma durumlarının geçerli değerleri.
5. Her aile için batarya ve kapanış durumlarının gerçek payload'da nasıl temsil edildiği.

Bu bilgiler gelmeden örnek şemaya bakarak üretim profili yazılmadı.

## Geçici uygulama kararı

Bu teslimde kullanım kolaylığı için gerçek şemalar beklenmeden örnek MQTT payload'ları ve örnek sıcaklık sınırlarıyla iki simülasyon profili eklendi. Gerçek cihazlarla birebir uyum iddiası yok. Gerçek entegrasyondan önce buradaki bilgilerin doğrulanması gerekir.
