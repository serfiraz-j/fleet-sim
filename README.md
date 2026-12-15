# Fleet Simulator

Node.js ve TypeScript ile sanal ventilatör ve konteyner filosu, MQTT telemetrisi ve canlı durum ekranı. Tam Docker kurulumu için Aşama 5 bölümüne bakın.

## Gereksinimler

- Node.js 22+, npm
- Docker + Docker Compose (EMQX için)
- Seed işlemi için ayrıca çalışan [Device Management API](https://github.com/serfiraz-j/device-management-api)

## Kurulum

```bash
npm ci
cp .env.example .env
docker network inspect biosys-dev >/dev/null 2>&1 || docker network create biosys-dev
docker compose up -d emqx redis
```

EMQX Dashboard: http://127.0.0.1:18083 (WebSocket Client portu: 8083). MQTT: `127.0.0.1:1883`.

## Simülatör

```bash
npm run sim
npm run sim -- --devices 50 --interval 1000
npm run sim -- --devices 50 --interval 1000 --seed 42
```

CLI argümanları verilmezse `.env` değerleri kullanılır. Her cihazın kendi MQTT istemcisi vardır; seri numaraları `SIM-0001`…`SIM-0050` olur. Başlangıç bağlantıları küçük gecikmelerle dağıtılır. Her 10 saniyede bir `toplam`, `online`, `mesaj`, `alarm`, `düşükPil` özeti yazılır. `Ctrl+C`/SIGTERM bütün cihazları düzgün kapatır.

## .env değişkenleri

| Değişken | Varsayılan / örnek | Anlamı |
| --- | --- | --- |
| `BROKER_URL` | `mqtt://127.0.0.1:1883` | MQTT broker |
| `DEVICES` | `1` | CLI `--devices` verilmezse cihaz sayısı |
| `SEED` | rastgele | CLI `--seed` verilmezse kullanılan başlangıç tohumu |
| `INTERVAL_MS` | `1000` | CLI `--interval` verilmezse tick aralığı (ms) |
| `DROP_PROBABILITY` | `0.0001` | Her bağlantılı cihaz/tick için rastgele kopma olasılığı (0–1) |
| `ALARM_PROBABILITY` | `0.002` | Her cihaz/tick için yeni alarm olasılığı (0–1) |
| `RECONNECT_MS` | `3000` | MQTT.js yeniden bağlanma deneme aralığı (ms) |
| `BATTERY_DRAIN_PER_TICK` | `0.02` | Tick başına pil azalması (yüzde puanı) |
| `REGISTRY_URL` | `http://127.0.0.1:3000` | Device Management API adresi |

### MQTT topic ve payload

- `sim/ventilator/{serialNumber}/telemetry` — QoS 0 JSON telemetri
- `sim/ventilator/{serialNumber}/status` — QoS 1 retained `online`/`offline`

Broker'a bağlanınca `online` retained yayımlanır. Beklenmedik bağlantı kopmasında EMQX cihazın LWT `offline` mesajını yayımlar. Normal kapatmada uygulama `offline` retained yayımlayıp sonra MQTT bağlantısını kapatır; normal kapanış LWT tetiklemez.

Telemetri örneği:

```json
{
  "serialNumber": "SIM-0001",
  "ts": "2026-11-12T08:00:00.000Z",
  "battery": 84.98,
  "metrics": { "pressure": 18.2, "flow": 32.3, "volume": 480.1, "spo2": 97.2 }
}
```

Batarya %20 altına indiğinde `lowBattery: true` eklenir; %0'da cihaz normal kapanır. Alarm oluşursa `alarm: { "type": "OUT_OF_RANGE", "metric": "pressure" }` eklenir, ilgili metrik normal aralık dışına çıkar ve birkaç tick sonra normale döner. Metrikler simülasyon amaçlı örnek değerlerdir; klinik kullanım için değildir. Sensör değerleri en fazla iki ondalık basamaktır.

## Tekrarlanabilir simülasyon

`--seed 42` verildiğinde her cihazın ölçümlerinde ve bağlantı kopması/alarm kararlarında aynı rastgele sayı dizisi kullanılır. Her cihazın bağımsız bir üreteci vardır; bağlantıların kurulma sırası diziyi etkilemez. Zaman damgaları gerçek saati kullandığı için farklı çalıştırmalarda aynı değildir. Seed verilmezse yeni bir rastgele seed oluşturulur ve başlangıçta log'a yazılır.

İki cihaz ailesinin gerçek MQTT topic, payload ve metrik aralıkları mentor tarafından bildirilmeden `container` veya `mixed` profilleri eklenmeyecek. İhtiyaç duyulan bilgiler `notes/sorular.md` dosyasında yer alır.

## API seed

Önce Device Management API'nin kendi PostgreSQL'iyle çalıştığından emin olun. Sonra:

```bash
npm run seed -- --devices 50
npm run seed -- --devices 50
```

`POST /devices` için `{ "name": "Simulated Ventilator SIM-0001", "serialNumber": "SIM-0001", "status": "ACTIVE" }` gönderilir. İlk çalıştırmada beklenen: `yeni=50 zatenKayıtlı=0 hata=0`. İkincide: `yeni=0 zatenKayıtlı=50 hata=0` (API veritabanı boş başlamışsa). `409` yalnız `DUPLICATE_SERIAL_NUMBER` hata koduyla birlikte mevcut kayıt sayılır. `400`, `500` ve bağlantı hataları raporlanır, hata varsa çıkış kodu 1 olur.

## Kontroller

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
```

### Aşama 2 kabul / manuel entegrasyon

1. `npm run sim -- --devices 50 --interval 1000` ile 10 dakika çalıştırın ve 10 saniyelik özetleri kontrol edin.
2. EMQX Dashboard'da 50 bağlı client olduğuna bakın. `sim/ventilator/+/status` topic'ine abone olun.
3. Bir cihazın ağ bağlantısını ani keserek retained `offline` LWT mesajını gözlemleyin; yeniden bağlanınca `online` bekleyin. `DROP_PROBABILITY=1` testinde her tick kopma olabileceğinden telemetri sayısı azalacaktır.
4. Seed komutunu iki kez çalıştırıp iki özet çıktısını saklayın.
5. Gerçek EMQX ekran görüntülerini ve 10 dakikalık testi mentor PR'ına ekleyin. Bunlar yalnızca gerçek ortamda doğrulanabilir; bu README testlerin gerçekleştirildiğini iddia etmez.

## Mimari ve notlar

- `src/index.ts` — CLI başlangıç noktası
- `src/config.ts` — env/CLI ve seri numarası doğrulaması
- `src/fleet.ts` — cihazların açılması/kapanması ve özet
- `src/device.ts` — MQTT, LWT ve bağlantı yaşam döngüsü
- `src/telemetry.ts` — her cihazın sensör, batarya ve alarm durumu
- `src/seed.ts`, `src/seed-cli.ts` — idempotent API kayıt işlemi
- `notes/asama-1.md`, `notes/asama-2.md` — aşama araştırmaları
- `docs/adr/0001-typescript.md` — TypeScript seçiminin gerekçesi

## Aşama 3 — Cihaz profilleri

Aynı program iki farklı **simülasyon profili** ile çalışabilir:

```bash
npm run sim -- --devices 50 --profile ventilator --seed 42
npm run sim -- --devices 50 --profile container --seed 42
npm run sim -- --devices 50 --profile mixed --seed 42
npm run seed -- --devices 50 --profile mixed
```

`mixed` cihazları sırayla iki aileye dağıtır. Tek cihazın MQTT bağlantısı ve kapanış mantığı iki ailede de aynıdır; yalnızca profil sınıfı üretilen telemetriyi ve topic önekini belirler.

| Profil | Telemetri topic'i | Ölçümler |
| --- | --- | --- |
| ventilator | `sim/ventilator/{serial}/telemetry` | pressure, flow, volume, spo2, battery |
| container | `sim/container/{serial}/telemetry` | temperature, transportStatus, battery |

**Önemli:** Bioguard sıcaklığı için bu aşamada `2–8 °C` gibi **örnek** değerler kullanıldı. Bunlar gerçek cihazın onaylanmış şeması veya alarm eşikleri değildir. Şema eşleşmesi için gerekli sorular `notes/sorular.md` dosyasındadır. İki cihaz ailesinin MQTT formatları şimdilik temsili tasarlanmıştır.

### Yeni profil nasıl eklenir?

1. `src/profiles/` içinde `DeviceProfile` sözleşmesini uygulayan yeni bir profil dosyası oluştur.
2. `src/profiles/index.ts` dosyasında `profiles` kaydına tek satır ekle.

`Device`, `Fleet` ve MQTT bağlantı kodlarında aileye özel `if` koşulu eklemek gerekmez. `--profile` yeni profil adını otomatik tanır. `mixed` bütün kayıtlı profiller arasında dengeli dağıtım yapar. Seed script'i mevcut API şeması gereği şimdilik `family` alanı göndermez; bu alan Aşama 4 migration'ından sonra eklenecek.

Vitest testlerini çalıştırmak için `npm test`, izleyerek çalıştırmak için `npm run test:watch` kullanılır. `npm ci` için lockfile bu bağımlılıkla birlikte güncellendi.

## Aşama 4 — Fleet State

Canlı bağlantı durumu Redis'te, kalıcı cihaz kayıt bilgileri Device Management API'nin PostgreSQL veritabanında tutulur.

```bash
npm ci
docker compose up -d emqx redis
npm run seed -- --devices 50 --profile mixed
npm run state
# Ayrı terminal:
npm run sim -- --devices 55 --interval 1000 --profile mixed --seed 42
```

Fleet State, `services/fleet-state/index.ts` üzerinden ayrı Node.js process'i olarak çalışır. Redis: `REDIS_URL` (varsayılan `redis://127.0.0.1:6379`), `OFFLINE_AFTER_SECONDS=30`, `REGISTRY_SYNC_SECONDS=30`.

İki cihaz ailesinin `sim/+/+/telemetry` ve `sim/+/+/status` topic'leri dinlenir. Geçersiz mesajlar atlanır. `device:{serial}` hash'inde `family, connection, battery, lastSeen, lowBattery, lastAlarm, registered, lifecycleStatus` alanları tutulur, seri numaraları `devices` set'indedir. `registry:id:{serial}` ile API ID'si saklanır. MQTT LWT gelmese bile 30 saniye veri alınmazsa bağlantı offline olur.

API çağrıları cihaz başına en çok 30 saniyede bir yapılarak yoğun yazma engellenir. Kayıtsız cihazlar `registered=false` olarak işaretlenir, oluşturulmaz. API kapalıyken Redis güncellenmeye devam eder.

**Aşama 4 API branch'i merge edilmeden seed ve Fleet State'i birlikte çalıştırmayın:** family alanı ile PATCH endpoint'i gerekir. `notes/asama-4.md` dosyasında örnek test komutları bulunur.

## Aşama 5 · Filo ekranı

İki depoyu aynı dizine klonla. Birleştirmeden önce API için feature/device-list,
simülatör için feature/fleet-status dallarını kullan. Docker Compose v2 ile boş kurulum:

```bash
docker network inspect biosys-dev >/dev/null 2>&1 || docker network create biosys-dev
cd device-management-api
cp .env.example .env
# .env içinde DB_PASSWORD için yerel bir parola belirle
docker compose up -d --build --wait
cd ../fleet-sim
docker compose build
docker compose run --rm --no-deps simulator node --import tsx src/seed-cli.ts --devices 50 --profile mixed
docker compose up -d
```

[Durum ekranı](http://127.0.0.1:8080) beş saniyede bir GET /api/fleet çağırır.
GET /api/fleet/summary aynı sayımları cihaz listesi olmadan verir.
Simülatör → EMQX → Fleet State → Redis hattı bağlantı ve telemetriyi taşır.
Fleet State, biosys-dev üzerinden http://api:3000 adresinden kayıt, isim ve
yaşam döngüsünü alır. PostgreSQL yalnız API'nin kendi ağına bağlıdır.
Compose varsayılan olarak 55 karma cihaz çalıştırır. FLEET_SIZE ile sayı,
FLEET_PORT ile ana makinedeki HTTP portu değişir. İlk 50 seri seed edildiyse
5 kayıtsız cihaz beklenir. Broker ve Redis yerel portları 1883 ve 6379'dur.

Deneme için API dizininde `docker compose stop api` ile kayıt kesintisini,
`docker compose start api` ile dönüşü izle. Fleet dizininde
`docker compose stop simulator` sonrasında bağlantı rozetlerini kontrol et.
Her iki dizinde `docker compose down` çalıştırmak kalıcı veriyi korur.

Yerel geliştirmede yalnız EMQX ve Redis'i Compose ile başlat, ardından ayrı
terminallerde npm run state ve npm run sim çalıştır. Fleet State için
BROKER_URL, REDIS_URL, REGISTRY_URL ve FLEET_PORT değerleri .env üzerinden okunur.

GET /api/fleet yanıtı devices, summary ve sources alanlarını içerir. Kaynaklardan
yalnız biri çalışıyorsa 200 döner ve toplam erişilebilen cihazları sayar.
İki kaynak da kapalıysa 503 döner. Redis'te kaydı olmayan kayıtlı cihaz offline
sayılır. Alarm sayısı son telemetrisinde alarm bulunan online cihazları, düşük
pil ise son pil uyarılarını kapsar. Son görülme ISO zaman damgasıdır.

CI kabul testi Chrome kaydını fleet-demo adıyla Actions'a yükler.
