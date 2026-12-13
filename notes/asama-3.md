# Aşama 3 — Profiller, testler ve CI

## Durum

Aşama 2 üzerine seed'li rastgele sayı üretici ve otomatik testler eklendi. `--seed 42` aynı tick sayısı için aynı sayısal sonuçları üretir; zaman damgaları gerçek zamanı kullanır.

Gerçek cihaz profilleri beklemede. Mentorun gerçek payload şemaları, topic kuralları ve metrik aralıkları bu projede henüz bulunmuyor. Sorular `notes/sorular.md` içinde.

## Araştırma notları

- **Open/Closed:** MQTT bağlantı ve filo yaşam döngüsü mantığı cihaz ailesine göre dallanmamalı. Yeni aile bir profil ve profil kaydı eklenerek genişletilebilmeli.
- **Interface / abstract class:** Yalnızca sözleşme gerekli olduğundan `DeviceProfile` için interface daha uygun. Ortak durum veya zorunlu uygulama paylaşılmadıkça abstract class gereksiz.
- **Unit / integration:** Random Walk ve batarya gibi ağsız testler unit testtir. HTTP üzerinden gerçek API/PostgreSQL ile çalışan 26 test integration testtir.
- **Seed:** Sabit tohum tekrarlanabilir rastgele değerler üretir. Testte sabit, normal kullanımda değişken tohum tercih edilir.
- **CI:** Workflow tetikleyicileri tanımlar; job izolasyonlu çalışma birimidir; step komut/aksiyondur; service container veritabanı gibi bağımlılıkları sağlar.

## Tamamlanacaklar

- Mentor verileri geldikten sonra `DeviceProfile`, ventilator/container profilleri, `--profile`, mixed modu ve profil destekli seed.
- İstenen Vitest geçişi ve profil testleri.
- API deposunda geliştirme veritabanından ayrı entegrasyon test veritabanı ve CI.
