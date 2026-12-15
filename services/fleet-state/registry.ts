export type LifecycleStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'DECOMMISSIONED';

export interface RegisteredDevice {
  id: number;
  serialNumber: string;
  status: LifecycleStatus;
}

export class RegistryClient {
  constructor(
    private readonly url: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async lookup(serial: string): Promise<RegisteredDevice | null> {
    const response = await this.fetchImpl(
      `${this.url.replace(/\/+$/, '')}/devices?serialNumber=${encodeURIComponent(serial)}`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!response.ok) throw new Error(`Registry GET HTTP ${response.status}`);
    const body: unknown = await response.json();
    if (!Array.isArray(body)) throw new Error('Registry liste yanıtı geçersiz');
    if (body.length === 0) return null;
    const data: unknown = body[0];
    if (
      typeof data !== 'object' ||
      data === null ||
      !('id' in data) ||
      !('serialNumber' in data) ||
      !('status' in data) ||
      typeof data.id !== 'number' ||
      !Number.isInteger(data.id) ||
      data.id < 1 ||
      data.serialNumber !== serial ||
      !['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'DECOMMISSIONED'].includes(String(data.status))
    ) {
      throw new Error('Registry cihaz yanıtı geçersiz');
    }
    return { id: data.id, serialNumber: serial, status: data.status as LifecycleStatus };
  }

  async sync(id: number, battery: number, lastSeen: string): Promise<void> {
    const response = await this.fetchImpl(`${this.url.replace(/\/+$/, '')}/devices/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ battery: Math.round(battery), lastSeen }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Registry PATCH HTTP ${response.status}`);
  }
}
