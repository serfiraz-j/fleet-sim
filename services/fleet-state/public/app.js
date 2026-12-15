'use strict';

const $ = (selector) => document.querySelector(selector);
const labels = {
  total: 'Toplam',
  online: 'Online',
  offline: 'Offline',
  alarm: 'Alarm',
  lowBattery: 'Düşük pil',
  unregistered: 'Kayıtsız',
};
const connections = { online: 'Online', offline: 'Offline', unknown: 'Bilinmiyor' };
const families = { ventilator: 'Ventilatör', container: 'Konteyner' };
const rows = new Map();
let devices = [];

for (const [id, label] of Object.entries(labels)) {
  const card = document.createElement('div');
  const value = document.createElement('b');
  value.id = id;
  value.textContent = '—';
  card.append(label, value);
  $('#cards').append(card);
}

function filter() {
  const term = $('#serialNumber').value.trim().toUpperCase();
  let count = 0;
  for (const device of devices) {
    const row = rows.get(device.serialNumber);
    const status = device.registered === false ? 'unregistered' : device.status;
    row.hidden =
      !device.serialNumber.includes(term) ||
      ['family', 'connection', 'status'].some((key) => {
        const value = $('#' + key).value;
        return value && value !== (key === 'status' ? status : device[key]);
      });
    if (!row.hidden) count++;
  }
  $('#count').textContent = count + ' / ' + devices.length;
  $('#empty').hidden = count > 0;
  $('#empty').textContent = devices.length ? 'Filtrelerle eşleşen cihaz yok.' : 'Henüz cihaz yok.';
}

function updateTimes() {
  for (const device of devices) {
    const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(device.lastSeen)) / 1000));
    rows.get(device.serialNumber).cells[6].textContent = Number.isFinite(seconds) ? seconds + ' saniye önce' : '—';
  }
}

function render(data) {
  devices = data.devices;
  const serials = new Set(devices.map((d) => d.serialNumber));
  for (const [key, row] of rows) {
    if (!serials.has(key)) {
      row.remove();
      rows.delete(key);
    }
  }
  for (const d of devices) {
    let row = rows.get(d.serialNumber);
    if (!row) {
      row = $('tbody').insertRow();
      rows.set(d.serialNumber, row);
      for (let i = 0; i < 7; i++) row.insertCell();
      row.cells[4].append(document.createElement('span'));
    }
    const cells = row.cells;
    cells[0].textContent = d.serialNumber + (d.alarm ? ' · Alarm' : '');
    cells[0].className = d.alarm ? 'warn' : '';
    cells[1].textContent = d.name ?? '—';
    cells[2].textContent = families[d.family] ?? '—';
    cells[3].textContent = d.registered === false ? 'Kayıtsız' : (d.status ?? '—');
    cells[4].firstChild.className = d.connection;
    cells[4].firstChild.textContent = '● ' + connections[d.connection];
    cells[5].textContent = d.battery === null ? '—' : '%' + Math.round(d.battery);
    cells[5].className = d.lowBattery ? 'warn' : '';
  }
  for (const key of Object.keys(labels)) $('#' + key).textContent = data.summary[key] ?? '—';
  updateTimes();
  filter();
}

function warn(message) {
  $('[role=alert]').hidden = !message;
  $('[role=alert]').textContent = message;
}

let pending = false;
async function refresh() {
  if (pending) return;
  pending = true;
  try {
    const response = await fetch('/api/fleet', { signal: AbortSignal.timeout(4800) });
    if (!response.ok) throw new Error();
    const data = await response.json();
    render(data);
    warn(
      !data.sources.registry
        ? 'Kayıt API’sine ulaşılamıyor. Yalnızca Redis kayıtları gösteriliyor.'
        : !data.sources.redis
          ? 'Redis bağlantısı kesildi. Yalnızca kayıtlı cihazlar ve son kaydedilen değerler gösteriliyor.'
          : '',
    );
    $('#time').textContent = 'Son güncelleme · ' + new Date().toLocaleTimeString('tr-TR') + ' · 5 sn';
  } catch {
    warn(
      'Filo verilerine ulaşılamıyor. ' + (devices.length ? 'Son değerler güncel olmayabilir.' : 'Yeniden deneniyor.'),
    );
    $('#empty').hidden = true;
  } finally {
    pending = false;
  }
}

$('form').oninput = filter;
$('form').onsubmit = (event) => event.preventDefault();
$('form').onreset = () => setTimeout(filter, 0);
refresh();
setInterval(refresh, 5000);
setInterval(updateTimes, 1000);
