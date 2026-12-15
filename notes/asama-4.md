# Aşama 4 — Fleet State ve API bağlantısı

- PostgreSQL cihaz kayıt defteri olarak kalır. Cihazın ACTIVE/INACTIVE/MAINTENANCE/DECOMMISSIONED durumu burada tutulur.
- Redis canlı durum için kullanılır: `device:{serial}` hash, `devices` set, `registry:id:{serial}` eşleşmesi. Redis AOF açık.
- MQTT wildcard: `sim/+/+/telemetry`, `sim/+/+/status`. Zod ile gerçek mesaj şekli doğrulanır. Hatalı mesaj atlanır.
- `lastSeen` mesajın alındığı sunucu zamanıdır; cihazın kendi saatine güvenilmez. LWT gelmese bile 30 saniye yeni veri yoksa offline kabul edilir.
- API `GET /devices?serialNumber` ile kayıt aranır, sonuç Redis'te önbelleğe alınır. Kayıtsız cihaz otomatik eklenmez. DECOMMISSIONED cihazların telemetri göndermesi loglanır.
- `PATCH /devices/:id` için Redis anahtarlı 30 saniyelik kilit kullanılır. 50 cihaz sürekli veri gönderirse üst sınır yaklaşık 100 istek/dakika (her cihaz 2/dakika), ilk kayıt aramaları ve başarısızlık tekrarları hariç.
- API kesilirse Redis güncellemesi devam eder; yeniden deneme için kısa geri çekilme uygulanır.

## Test / kabul

```bash
npm ci
docker compose up -d emqx redis
npm run seed -- --devices 50 --profile mixed
npm run state
npm run sim -- --devices 55 --profile mixed
docker compose exec redis redis-cli SMEMBERS devices
docker compose exec redis redis-cli HGETALL device:SIM-0055
```

API `http://127.0.0.1:3000` adresinde açık olmalıdır. Simulator durdurulduktan 31 saniye sonra kayıtların bağlantı durumu offline olmalıdır. Gerçek EMQX/Redis/API ile uzun süreli manuel kanıt, otomatik unit testlerden ayrıdır.

## Otomatik kabul testi

Gerçek EMQX, Redis, PostgreSQL ve API ile 55 cihazlık kabul testi GitHub Actions'ta başarıyla çalıştı. Ayrıntılar `docs/stage4-test-report.md` dosyasında.
