# Aşama 4 — Test Sonuçları

## Otomatik kontroller

- Device Management API: **35/35** entegrasyon testi (26 mevcut + 9 yeni), lint ve Prettier kontrolü başarılı.
- Fleet Simulator: **24/24** Vitest testi, TypeScript, lint ve Prettier kontrolü başarılı.
- Aşama 4 gerçek servis kabul testi: GitHub Actions üzerinde **başarılı**. İzlenen çalışma: [Fleet Simulator CI run #49645340917](https://github.com/serfiraz-j/fleet-sim/actions/runs/49645340917).

## Gerçek servis kabul testi

GitHub Actions ortamında PostgreSQL 18, Device Management API, EMQX ve Redis çalıştırıldı.

1. Mixed profil ile 50 cihaz API'ye kaydedildi.
2. 55 sanal MQTT cihazı başlatıldı. Redis'teki `devices` set'inde **55** seri numarası görüldü.
3. Hash kayıtlarında **50** cihaz `registered=true`, **5** cihaz `registered=false` olarak doğrulandı.
4. API'deki `battery` ve `lastSeen` alanlarının PATCH ile güncellendiği doğrulandı.
5. API kapatıldı; Fleet State çalışmaya ve Redis'teki `lastSeen` bilgisini güncellemeye devam etti.
6. API yeniden başlatıldı; PATCH güncellemelerinin devam ettiği doğrulandı.
7. Simulator sonlandırıldı; **55/55 cihazın** Redis'te `connection=offline` olduğu doğrulandı.

Kabul testi hızlandırmak için `OFFLINE_AFTER_SECONDS=3` ile çalıştırıldı. Üretim varsayılanı **30 saniyedir**; 30 saniyelik mantığın zaman ilerletilerek test edilmesi Vitest kapsamında yer alır.

Not: Bu test otomatik GitHub Actions çalışmasıdır; gerçek cihazlarla klinik veya saha doğrulaması değildir. Kullanılan iki profil hâlâ simülasyon amaçlıdır.
