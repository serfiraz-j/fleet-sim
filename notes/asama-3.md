# Aşama 3 — Profiller, testler ve CI

## Durum

Aşama 2 üzerine seed'li rastgele sayı üretici ve otomatik testler eklendi. `--seed 42` aynı tick sayısı için aynı sayısal sonuçları üretir; zaman damgaları gerçek zamanı kullanır.

İki simülasyon profili eklendi: ventilator ve container. Gerçek cihaz şemaları olmadığı için Bioguard sıcaklık sınırları ve topic yapıları temsilîdir. Onay gerektiren bilgiler `notes/sorular.md` dosyasında.

## Araştırma notları

- **Open/Closed:** MQTT bağlantı ve filo yaşam döngüsü mantığı cihaz ailesine göre dallanmamalı. Yeni aile bir profil ve profil kaydı eklenerek genişletilebilmeli.
- **Interface / abstract class:** Yalnızca sözleşme gerekli olduğundan `DeviceProfile` için interface daha uygun. Ortak durum veya zorunlu uygulama paylaşılmadıkça abstract class gereksiz.
- **Unit / integration:** Random Walk ve batarya gibi ağsız testler unit testtir. HTTP üzerinden gerçek API/PostgreSQL ile çalışan 26 test integration testtir.
- **Seed:** Sabit tohum tekrarlanabilir rastgele değerler üretir. Testte sabit, normal kullanımda değişken tohum tercih edilir.
- **CI:** Workflow tetikleyicileri tanımlar; job izolasyonlu çalışma birimidir; step komut/aksiyondur; service container veritabanı gibi bağımlılıkları sağlar.

## Tamamlanacaklar

- Gerçek şemalar iletildiğinde temsilî profil payload ve eşiklerinin güncellenmesi.
- Unit testler Vitest ile çalışıyor; CI lint, typecheck ve Vitest kontrolünü yapıyor.
- API deposunda geliştirme veritabanından ayrı entegrasyon test veritabanı ve CI.
