import fs from 'fs';
import path from 'path';
import { pingHost, checkTcpPort } from './networkEngine';
import { NetworkDevice, AlertRule, ActiveAlert, AuditLog, AvailabilityProfile, LocationGroupType } from '../src/types';
import { INITIAL_ALERT_RULES } from '../src/mockData';
import { sleepScheduleStore } from './sleepScheduleStore';
import { locationStore } from './locationStore';

const DATA_DIR = path.join(process.cwd(), 'data');
const DEVICES_FILE = path.join(DATA_DIR, 'devices.json');

// Helper to identify RFC 1918 private subnets
function isPrivateIpAddress(ip: string): boolean {
  if (!ip) return false;
  if (ip === '127.0.0.1' || ip === 'localhost') return false;
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4) return false;
  if (parts[0] === 10) return true; // 10.0.0.0/8
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true; // 172.16.0.0/12
  if (parts[0] === 192 && parts[1] === 168) return true; // 192.168.0.0/16
  return false;
}

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    console.error('Failed to create data directory:', err);
  }
}

export class DeviceStore {
  private devices: NetworkDevice[] = [];
  private alertRules: AlertRule[] = [];
  private activeAlerts: ActiveAlert[] = [];
  private auditLogs: AuditLog[] = [];
  private pollIntervalSeconds = 0;
  private isPollingActive = false;
  private pollTimer: NodeJS.Timeout | null = null;
  private saveDebounceTimer: NodeJS.Timeout | null = null;
  private isCurrentlyPolling = false;
  private inFlightPollPromise: Promise<NetworkDevice[]> | null = null;

  constructor() {
    this.loadState();
    this.startBackgroundPoller();
  }

  private loadState() {
    try {
      if (fs.existsSync(DEVICES_FILE)) {
        const data = fs.readFileSync(DEVICES_FILE, 'utf-8');
        const parsed = JSON.parse(data);
        this.devices = Array.isArray(parsed) ? parsed : [];
      } else {
        this.devices = [];
        this.saveDevices();
      }
    } catch (err) {
      console.warn('Error reading devices file, initializing empty:', err);
      this.devices = [];
      this.saveDevices();
    }

    // Ensure availabilityProfile, maintenance status, and Nodos/Zonas location migration are initialized on each device
    const defaultCentral = locationStore.getDefaultCentralNode();
    let stateChanged = false;
    let migratedCount = 0;

    this.devices.forEach(d => {
      if (!d.availabilityProfile) {
        if (
          d.name.includes('LAPTOP') ||
          d.name.includes('TEST') ||
          d.name.includes('VARIABLE') ||
          d.name.includes('SALA')
        ) {
          d.availabilityProfile = 'occasional_variable';
          d.sleepScheduleEnabled = false;
          d.sleepScheduleTag = 'Perfil 3: Apagado Variable';
        } else if (d.sleepScheduleEnabled === true) {
          d.availabilityProfile = 'scheduled_sleep';
          d.sleepScheduleTag = 'Perfil 1: Modo Descanso';
        } else if (d.sleepScheduleEnabled === false) {
          d.availabilityProfile = 'always_active_24_7';
          d.sleepScheduleTag = 'Perfil 2: Siempre Activo 24/7';
        } else {
          d.availabilityProfile = 'always_active_24_7';
          d.sleepScheduleEnabled = false;
          d.sleepScheduleTag = 'Perfil 2: Siempre Activo 24/7';
        }
        stateChanged = true;
      }

      if (d.isMaintenance === undefined) {
        d.isMaintenance = false;
        stateChanged = true;
      }

      const matchedLoc = d.locationId ? locationStore.getLocationById(d.locationId) : undefined;
      if (!matchedLoc) {
        d.locationId = defaultCentral.id;
        d.locationGroup = defaultCentral.groupType;
        d.locationName = defaultCentral.name;
        if (!d.location) {
          d.location = defaultCentral.name;
        }
        stateChanged = true;
        migratedCount++;
      } else if (d.locationName !== matchedLoc.name || d.locationGroup !== matchedLoc.groupType) {
        d.locationName = matchedLoc.name;
        d.locationGroup = matchedLoc.groupType;
        stateChanged = true;
      }
      if (d.status === 'esperando_encendido') {
        d.status = d.isMaintenance ? 'maintenance' : 'offline';
        stateChanged = true;
      }
    });

    if (stateChanged) {
      this.saveDevices();
    }

    this.alertRules = INITIAL_ALERT_RULES;
    this.addLog('core-poller', 'system_info', 'info', 'Motor de sondeo real Elektroi NMS iniciado (Base de datos: devices.json).');
    if (migratedCount > 0) {
      this.addLog(
        'location_migration',
        'system_info',
        'info',
        `Migración automática completada: ${migratedCount} dispositivos existentes asignados al nodo "${defaultCentral.name}".`
      );
    }
  }

  private saveDevices() {
    if (this.saveDebounceTimer) {
      clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    try {
      fs.writeFileSync(DEVICES_FILE, JSON.stringify(this.devices, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error saving devices to disk:', err);
    }
  }

  private scheduleSaveDevices() {
    if (this.saveDebounceTimer) return;
    this.saveDebounceTimer = setTimeout(() => {
      this.saveDebounceTimer = null;
      this.saveDevices();
    }, 300);
  }

  public getDevices(): NetworkDevice[] {
    return this.devices;
  }

  public getAlertRules(): AlertRule[] {
    return this.alertRules;
  }

  public getActiveAlerts(): ActiveAlert[] {
    return this.activeAlerts;
  }

  public getAuditLogs(): AuditLog[] {
    return this.auditLogs.slice(0, 100);
  }

  public getPollerStatus() {
    return {
      isPollingActive: this.isPollingActive,
      intervalSeconds: this.pollIntervalSeconds,
      isCurrentlyPolling: this.isCurrentlyPolling,
      totalDevices: this.devices.length,
      onlineDevices: this.devices.filter(d => d.status === 'online').length,
      warningDevices: this.devices.filter(d => d.status === 'warning').length,
      criticalDevices: this.devices.filter(d => d.status === 'critical' || d.status === 'offline').length,
      sleepDevices: this.devices.filter(d => d.status === 'modo_descanso' || d.status === 'descanso_probable' || d.status === 'esperando_encendido').length
    };
  }

  public setPollingInterval(seconds: number) {
    this.pollIntervalSeconds = seconds;
    this.isPollingActive = seconds > 0;
    this.restartPoller();
  }

  public addLog(source: string, eventType: AuditLog['eventType'], severity: AuditLog['severity'], message: string, details?: Record<string, any>) {
    const log: AuditLog = {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toLocaleTimeString(),
      source,
      eventType,
      severity,
      message,
      details
    };
    this.auditLogs.unshift(log);
    if (this.auditLogs.length > 200) {
      this.auditLogs.pop();
    }
    return log;
  }

  private resolveLocationFields(input: Partial<NetworkDevice>) {
    const matched = input.locationId
      ? locationStore.getLocationById(input.locationId)
      : input.locationName
      ? locationStore.getLocations().find(l => l.name.toLowerCase() === input.locationName?.toLowerCase())
      : undefined;
    const resolved = matched || locationStore.getDefaultCentralNode();
    return {
      locationId: resolved.id,
      locationGroup: resolved.groupType,
      locationName: resolved.name,
      location: input.location?.trim() || resolved.name
    };
  }

  public async addDevice(deviceInput: Partial<NetworkDevice> & { ipAddress: string }): Promise<NetworkDevice> {
    const id = deviceInput.id || `dev-${Date.now()}`;
    const ip = deviceInput.ipAddress || '127.0.0.1';

    // Initial probe to get real status
    const ping = await pingHost(ip, 2, 2);

    const isOnline = ping.online;
    const latency = ping.latencyMs;
    const packetLoss = ping.packetLossPercent;
    const minLat = ping.minLatencyMs;
    const maxLat = ping.maxLatencyMs;
    const jitter = ping.jitterMs;

    const locFields = this.resolveLocationFields(deviceInput);

    const profile: AvailabilityProfile = deviceInput.availabilityProfile || (
      (deviceInput.type === 'server_pc' && (deviceInput.name?.startsWith('PC-') || !deviceInput.name?.includes('SERVER'))) ||
      deviceInput.type === 'printer' ||
      deviceInput.type === 'ip_phone'
        ? 'scheduled_sleep'
        : 'always_active_24_7'
    );

    const newDevice: NetworkDevice = {
      id,
      name: deviceInput.name || `Equipo ${ip}`,
      hostname: deviceInput.hostname || `host-${ip.replace(/\./g, '-')}`,
      ipAddress: ip,
      macAddress: deviceInput.macAddress || `00:1A:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}`,
      type: deviceInput.type || 'server_pc',
      vendor: deviceInput.vendor || 'Dispositivo de Red',
      model: deviceInput.model || 'Genérico',
      rackPosition: deviceInput.rackPosition || 'Rack 1',
      status: isOnline ? (latency > 100 ? 'warning' : 'online') : 'offline',
      uptimeDays: isOnline ? 1 : 0,
      lastPolled: new Date().toLocaleTimeString(),
      snmpVersion: deviceInput.snmpVersion || 'v2c',
      availabilityProfile: profile,
      sleepScheduleEnabled: profile === 'scheduled_sleep',
      sleepScheduleTag: profile === 'scheduled_sleep'
        ? 'Perfil 1: Modo Descanso'
        : profile === 'always_active_24_7'
        ? 'Perfil 2: Siempre Activo 24/7'
        : 'Perfil 3: Apagado Variable',
      isMaintenance: Boolean(deviceInput.isMaintenance),
      maintenanceReason: deviceInput.maintenanceReason,
      maintenanceExpiresAt: deviceInput.maintenanceExpiresAt,
      ping: {
        currentLatencyMs: latency,
        minLatencyMs: minLat,
        maxLatencyMs: maxLat,
        packetLossPercent: packetLoss,
        jitterMs: jitter,
        history: [{ time: new Date().toLocaleTimeString(), latency, loss: packetLoss }]
      },
      ...deviceInput,
      ...locFields
    };

    this.devices.push(newDevice);
    this.saveDevices();

    this.addLog(
      newDevice.name,
      'device_added',
      'info',
      `Nuevo equipo agregado: ${newDevice.name} (${newDevice.ipAddress}) en ${newDevice.locationName}. Estado inicial: ${newDevice.status} (${latency}ms).`
    );

    return newDevice;
  }

  public async addDevicesBulk(
    devicesInput: Array<Partial<NetworkDevice> & { ipAddress: string }>,
    options: { deferProbe?: boolean } = {}
  ): Promise<{ added: NetworkDevice[]; skipped: string[] }> {
    const added: NetworkDevice[] = [];
    const skipped: string[] = [];
    const existingIps = new Set(this.devices.map(d => d.ipAddress.toLowerCase().trim()));
    const nowStr = new Date().toLocaleTimeString();
    const baseTs = Date.now();

    for (let idx = 0; idx < devicesInput.length; idx++) {
      const item = devicesInput[idx];
      const ip = item.ipAddress?.trim();
      if (!ip) continue;
      if (existingIps.has(ip.toLowerCase())) {
        skipped.push(ip);
        continue;
      }
      existingIps.add(ip.toLowerCase());

      const id = item.id || `dev-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
      const cleanName = item.name || `Equipo ${ip}`;
      const locFields = this.resolveLocationFields(item);
      const profile: AvailabilityProfile = item.availabilityProfile || (
        (item.type === 'server_pc' && (cleanName.startsWith('PC-') || !cleanName.includes('SERVER'))) ||
        item.type === 'printer' ||
        item.type === 'ip_phone'
          ? 'scheduled_sleep'
          : 'always_active_24_7'
      );

      const newDevice: NetworkDevice = {
        id,
        name: cleanName,
        hostname: item.hostname || `host-${ip.replace(/[^a-zA-Z0-9]/g, '-')}`,
        ipAddress: ip,
        macAddress: item.macAddress || `00:1A:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}`,
        type: item.type || 'server_pc',
        vendor: item.vendor || 'Dispositivo de Red',
        model: item.model || 'Genérico',
        rackPosition: item.rackPosition || 'Rack 1',
        status: 'esperando_encendido',
        uptimeDays: 0,
        lastPolled: nowStr,
        snmpVersion: item.snmpVersion || 'v2c',
        availabilityProfile: profile,
        sleepScheduleEnabled: profile === 'scheduled_sleep',
        sleepScheduleTag: profile === 'scheduled_sleep'
          ? 'Perfil 1: Modo Descanso'
          : profile === 'always_active_24_7'
          ? 'Perfil 2: Siempre Activo 24/7'
          : 'Perfil 3: Apagado Variable',
        isMaintenance: false,
        ping: {
          currentLatencyMs: 0,
          minLatencyMs: 0,
          maxLatencyMs: 0,
          packetLossPercent: 0,
          jitterMs: 0,
          history: [{ time: nowStr, latency: 0, loss: 0 }]
        },
        ...item,
        ...locFields
      };

      this.devices.push(newDevice);
      added.push(newDevice);
    }

    // Persist immediately to disk so devices are never lost on poll, refresh, or restart
    if (added.length > 0) {
      this.saveDevices();

      // When deferProbe is omitted/false (direct API callers), run batched 5-at-a-time probes with 200ms pauses
      if (!options.deferProbe) {
        const BATCH_SIZE = 5;
        const BATCH_DELAY_MS = 200;
        for (let i = 0; i < added.length; i += BATCH_SIZE) {
          const batch = added.slice(i, i + BATCH_SIZE);
          await Promise.all(
            batch.map(dev =>
              this.probeSingleDeviceInternal(dev, {
                pingCount: 1,
                pingTimeoutSec: 1,
                tcpFallbackMs: 450,
                isInitialProbe: true
              })
            )
          );
          if (i + BATCH_SIZE < added.length) {
            await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
          }
        }
        this.saveDevices();
      }

      this.addLog(
        'bulk_import',
        'device_added',
        'info',
        `Importación masiva completada: ${added.length} nuevos dispositivos guardados en disco.${skipped.length > 0 ? ` (${skipped.length} omitidos por ya existir)` : ''}`
      );
    }

    return { added, skipped };
  }

  public removeDevice(id: string): boolean {
    const index = this.devices.findIndex(d => d.id === id);
    if (index !== -1) {
      const removed = this.devices[index];
      this.devices.splice(index, 1);
      this.saveDevices();
      this.addLog(removed.name, 'user_action', 'warning', `Dispositivo eliminado del monitoreo: ${removed.name} (${removed.ipAddress})`);
      return true;
    }
    return false;
  }

  public updateDevice(id: string, updates: Partial<NetworkDevice>): NetworkDevice | null {
    const dev = this.devices.find(d => d.id === id);
    if (!dev) return null;

    if (updates.locationId) {
      const loc = locationStore.getLocationById(updates.locationId);
      if (loc) {
        updates.locationGroup = loc.groupType;
        updates.locationName = loc.name;
      }
    }

    Object.assign(dev, updates);
    this.saveDevices();
    return dev;
  }

  public assignDevicesToLocation(deviceIds: string[] | undefined, targetLocationId: string): { updatedCount: number; locationName: string } {
    const targetLoc = locationStore.getLocationById(targetLocationId) || locationStore.getDefaultCentralNode();
    let updatedCount = 0;

    this.devices.forEach(dev => {
      if (!deviceIds || deviceIds.includes(dev.id)) {
        dev.locationId = targetLoc.id;
        dev.locationGroup = targetLoc.groupType;
        dev.locationName = targetLoc.name;
        if (!dev.location || dev.location === 'Red Local') {
          dev.location = targetLoc.name;
        }
        updatedCount++;
      }
    });

    if (updatedCount > 0) {
      this.saveDevices();
      this.addLog(
        'location_migration',
        'user_action',
        'info',
        `${updatedCount} equipo(s) asignado(s) a ${targetLoc.groupType === 'nodo' ? 'Nodo' : 'Zona'} "${targetLoc.name}".`
      );
    }

    return { updatedCount, locationName: targetLoc.name };
  }

  public syncLocationNameOnDevices(locationId: string, name: string, groupType: LocationGroupType) {
    let changed = false;
    this.devices.forEach(dev => {
      if (dev.locationId === locationId) {
        dev.locationName = name;
        dev.locationGroup = groupType;
        changed = true;
      }
    });
    if (changed) {
      this.saveDevices();
    }
  }

  public reassignDevicesOnLocationDelete(deletedLocationId: string): number {
    const central = locationStore.getDefaultCentralNode();
    let count = 0;
    this.devices.forEach(dev => {
      if (dev.locationId === deletedLocationId) {
        dev.locationId = central.id;
        dev.locationGroup = central.groupType;
        dev.locationName = central.name;
        count++;
      }
    });
    if (count > 0) {
      this.saveDevices();
      this.addLog(
        'location_migration',
        'user_action',
        'info',
        `${count} equipo(s) reasignado(s) al nodo "${central.name}" tras eliminar ubicación.`
      );
    }
    return count;
  }

  public acknowledgeAlert(alertId: string, user = 'Operador NOC') {
    const alert = this.activeAlerts.find(a => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedBy = user;
      alert.acknowledgedAt = new Date().toLocaleTimeString();
      this.addLog(alert.deviceName, 'user_action', 'info', `Alerta reconocida por ${user}: ${alert.title}`);
    }
  }

  public resolveAlert(alertId: string) {
    const idx = this.activeAlerts.findIndex(a => a.id === alertId);
    if (idx !== -1) {
      const removed = this.activeAlerts[idx];
      this.activeAlerts.splice(idx, 1);
      this.addLog(removed.deviceName, 'alert_resolved', 'info', `Alerta resuelta: ${removed.title}`);
    }
  }

  /**
   * Probe a single device strictly bounded under 3000ms with try/catch/finally.
   * Guarantees device never remains stuck in 'esperando_encendido' (INICIANDO).
   */
  private async probeSingleDeviceInternal(
    dev: NetworkDevice,
    options: {
      pingCount?: number;
      pingTimeoutSec?: number;
      tcpFallbackMs?: number;
      isInitialProbe?: boolean;
    } = {}
  ): Promise<NetworkDevice> {
    const pingCount = options.pingCount ?? 1;
    const pingTimeoutSec = options.pingTimeoutSec ?? 1;
    const tcpFallbackMs = options.tcpFallbackMs ?? 450;
    const isInitialProbe = options.isInitialProbe ?? (dev.status === 'esperando_encendido');
    const nowStr = new Date().toLocaleTimeString();

    let probeCompletedWithoutError = false;

    try {
      const ping = await pingHost(dev.ipAddress, pingCount, pingTimeoutSec, tcpFallbackMs, 2800);
      probeCompletedWithoutError = true;

      const isOnline = ping.online && ping.packetLossPercent < 100;
      const currentLat = isOnline ? ping.latencyMs : 0;
      const packetLoss = ping.packetLossPercent;
      const minLat = isOnline ? ping.minLatencyMs : 0;
      const maxLat = isOnline ? ping.maxLatencyMs : 0;
      const jitter = isOnline ? ping.jitterMs : 0;

      const history = [...(dev.ping?.history || [])];
      history.push({
        time: nowStr,
        latency: currentLat,
        loss: packetLoss
      });
      if (history.length > 25) {
        history.shift();
      }

      dev.ping = {
        currentLatencyMs: currentLat,
        minLatencyMs: minLat,
        maxLatencyMs: maxLat,
        packetLossPercent: packetLoss,
        jitterMs: jitter,
        history
      };

      const prevStatus = dev.status;
      const sleepEval = sleepScheduleStore.evaluateDeviceState(dev, isOnline, prevStatus);
      dev.sleepStatusNote = sleepEval.statusNote;

      if (dev.isMaintenance) {
        dev.status = 'maintenance';
        this.activeAlerts = this.activeAlerts.filter(a => a.deviceId !== dev.id);
      } else if (!isOnline) {
        // Never leave newly imported or failed probes stuck in 'esperando_encendido' (INICIANDO)
        dev.status = sleepEval.newStatus === 'esperando_encendido' ? 'offline' : sleepEval.newStatus;
      } else if (packetLoss > 20 || currentLat > 120) {
        dev.status = 'critical';
      } else if (packetLoss > 5 || currentLat > 60) {
        dev.status = 'warning';
      } else {
        dev.status = 'online';
      }

      dev.uptimeDays = isOnline ? Math.max(1, dev.uptimeDays || 1) : 0;
      dev.lastPolled = nowStr;

      if (prevStatus !== dev.status) {
        if (dev.status === 'maintenance') {
          this.addLog(dev.name, 'state_change', 'info', `[Modo Mantenimiento] ${dev.name} (${dev.ipAddress}): ${sleepEval.statusNote}`);
          this.activeAlerts = this.activeAlerts.filter(a => a.deviceId !== dev.id);
        } else if (dev.status === 'modo_descanso') {
          this.addLog(dev.name, 'state_change', 'info', `[Modo Descanso] ${dev.name} (${dev.ipAddress}): ${sleepEval.statusNote}. Alertas de desconexión suprimidas.`);
          this.activeAlerts = this.activeAlerts.filter(a => !(a.deviceId === dev.id && (a.title.includes('Fuera de Línea') || a.title.includes('Falla de Encendido'))));
        } else if (dev.status === 'descanso_probable') {
          this.addLog(dev.name, 'state_change', 'info', `[Descanso Probable] ${dev.name} (${dev.ipAddress}): Transición de apagado 13:00 - 14:00 hs. Alerta crítica suprimida.`);
          this.activeAlerts = this.activeAlerts.filter(a => !(a.deviceId === dev.id && (a.title.includes('Fuera de Línea') || a.title.includes('Falla de Encendido'))));
        } else if (dev.status === 'offline') {
          if (sleepEval.suppressAlert) {
            this.addLog(dev.name, 'state_change', 'info', `[Perfil Variable] ${dev.name} (${dev.ipAddress}): Apagado no crítico. Alerta suprimida.`);
            this.activeAlerts = this.activeAlerts.filter(a => !(a.deviceId === dev.id && (a.title.includes('Fuera de Línea') || a.title.includes('Falla de Encendido'))));
          } else if (sleepEval.isWakeUpFailure) {
            this.addLog(dev.name, 'device_offline', 'critical', `¡Falla de encendido matutino! ${dev.name} (${dev.ipAddress}) no respondió tras vencer tolerancia de 15 min.`);
            this.createAlert(dev, 'critical', 'Falla de Encendido Matutino', `${dev.name} (${dev.ipAddress}) no respondió a las 07:15 hs tras ventana de tolerancia matutina.`);
          } else {
            this.addLog(dev.name, 'device_offline', 'critical', `¡Equipo fuera de línea! ${dev.name} (${dev.ipAddress}) no responde a ping.`);
            this.createAlert(dev, 'critical', 'Dispositivo Fuera de Línea', `Pérdida del 100% de paquetes ICMP hacia ${dev.ipAddress}`);
          }
        } else if (dev.status === 'online') {
          if (prevStatus === 'offline') {
            this.addLog(dev.name, 'alert_resolved', 'info', `Equipo recuperado: ${dev.name} (${dev.ipAddress}) volvió a responder (${ping.latencyMs}ms).`);
          } else if (prevStatus === 'modo_descanso' || prevStatus === 'descanso_probable' || prevStatus === 'esperando_encendido' || prevStatus === 'maintenance') {
            this.addLog(dev.name, 'state_change', 'info', `Equipo activo y operativo: ${dev.name} (${dev.ipAddress}) telemetría recibida.`);
          }
          this.activeAlerts = this.activeAlerts.filter(a => !(a.deviceId === dev.id && (a.title.includes('Fuera de Línea') || a.title.includes('Falla de Encendido'))));
        }
      }

      const isAlertsSuppressed =
        dev.status === 'modo_descanso' ||
        dev.status === 'descanso_probable' ||
        dev.status === 'maintenance' ||
        (dev.availabilityProfile === 'occasional_variable' && !isOnline);

      if (!isAlertsSuppressed) {
        for (const rule of this.alertRules) {
          if (!rule.enabled) continue;
          if (rule.deviceType !== 'all' && dev.type !== rule.deviceType) continue;

          if (rule.metricKey === 'currentLatencyMs' || rule.metricKey === 'latency') {
            const thresh = Number(rule.threshold);
            if (dev.ping.currentLatencyMs > thresh) {
              this.createAlert(
                dev,
                rule.severity,
                `Latencia Crítica RTT (${dev.ping.currentLatencyMs}ms > ${thresh}ms)`,
                `La latencia ICMP hacia ${dev.name} (${dev.ipAddress}) superó el umbral de ${thresh}ms (Actual: ${dev.ping.currentLatencyMs}ms)`
              );
            }
          } else if (rule.metricKey === 'cpuUsagePercent' && dev.serverMetrics) {
            const thresh = Number(rule.threshold);
            if (dev.serverMetrics.cpuUsagePercent > thresh) {
              this.createAlert(
                dev,
                rule.severity,
                `Uso de CPU Excesivo (${dev.serverMetrics.cpuUsagePercent}% > ${thresh}%)`,
                `El uso de CPU en ${dev.name} (${dev.ipAddress}) superó el umbral de ${thresh}% (Actual: ${dev.serverMetrics.cpuUsagePercent}%)`
              );
            }
          }
        }
      }

      if (dev.serverMetrics && dev.serverMetrics.services && isOnline) {
        for (const svc of dev.serverMetrics.services) {
          const portResult = await checkTcpPort(dev.ipAddress, svc.port, 700);
          svc.status = portResult.open ? 'running' : 'stopped';
          svc.latencyMs = portResult.latencyMs;
          svc.lastChecked = nowStr;
        }
      }
    } catch (err) {
      console.error(`Error polling device ${dev.name} (${dev.ipAddress}):`, err);
      dev.status = dev.isMaintenance ? 'maintenance' : 'offline';
      dev.uptimeDays = 0;
      dev.ping = {
        currentLatencyMs: 0,
        minLatencyMs: 0,
        maxLatencyMs: 0,
        packetLossPercent: 100,
        jitterMs: 0,
        history: [...(dev.ping?.history || []).slice(-24), { time: nowStr, latency: 0, loss: 100 }]
      };
      dev.lastPolled = nowStr;
    } finally {
      if (!probeCompletedWithoutError || (dev.status as string) === 'esperando_encendido') {
        dev.status = dev.isMaintenance ? 'maintenance' : 'offline';
      }
      if (!dev.lastPolled) {
        dev.lastPolled = nowStr;
      }
    }

    return dev;
  }

  public async probeDeviceById(id: string): Promise<NetworkDevice | null> {
    const dev = this.devices.find(d => d.id === id);
    if (!dev) return null;

    await this.probeSingleDeviceInternal(dev, {
      pingCount: 1,
      pingTimeoutSec: 1,
      tcpFallbackMs: 450,
      isInitialProbe: dev.status === 'esperando_encendido'
    });
    this.scheduleSaveDevices();
    return dev;
  }

  /**
   * Run real ICMP ping & service probe on all devices in batches of max 5 with 200ms chunk delay
   */
  public async pollAll(): Promise<NetworkDevice[]> {
    if (this.inFlightPollPromise) {
      return this.inFlightPollPromise;
    }

    this.isCurrentlyPolling = true;
    this.inFlightPollPromise = (async () => {
      try {
        const snapshot = [...this.devices];
        const pingCount = snapshot.length > 15 ? 1 : 2;
        const pingTimeoutSec = snapshot.length > 15 ? 1 : 2;
        const tcpFallbackMs = snapshot.length > 15 ? 450 : 600;
        const CONCURRENCY = 5;
        const BATCH_DELAY_MS = 200;

        for (let i = 0; i < snapshot.length; i += CONCURRENCY) {
          const chunk = snapshot.slice(i, i + CONCURRENCY);
          await Promise.all(
            chunk.map(dev =>
              this.probeSingleDeviceInternal(dev, {
                pingCount,
                pingTimeoutSec,
                tcpFallbackMs,
                isInitialProbe: dev.status === 'esperando_encendido'
              })
            )
          );
          if (i + CONCURRENCY < snapshot.length) {
            await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
          }
        }
        this.saveDevices();
      } finally {
        this.isCurrentlyPolling = false;
        this.inFlightPollPromise = null;
      }

      return this.devices;
    })();

    return this.inFlightPollPromise;
  }

  private createAlert(device: NetworkDevice, severity: ActiveAlert['severity'], title: string, message: string) {
    const exists = this.activeAlerts.some(a => a.deviceId === device.id && a.title === title && !a.acknowledged);
    if (!exists) {
      const newAlert: ActiveAlert = {
        id: `alert-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        deviceId: device.id,
        deviceName: device.name,
        deviceIp: device.ipAddress,
        deviceType: device.type,
        severity,
        title,
        message,
        value: `${device.ping.currentLatencyMs}ms / ${device.ping.packetLossPercent}% loss`,
        threshold: 'Normal',
        timestamp: new Date().toLocaleTimeString(),
        acknowledged: false
      };
      this.activeAlerts.unshift(newAlert);
      if (this.activeAlerts.length > 50) {
        this.activeAlerts.pop();
      }
    }
  }

  public setDeviceSleepSchedule(id: string, enabled: boolean): NetworkDevice | null {
    const dev = this.devices.find(d => d.id === id);
    if (!dev) return null;
    dev.sleepScheduleEnabled = enabled;
    dev.sleepScheduleTag = enabled ? 'Oficina / Con Descanso' : 'Infraestructura 24/7';
    this.saveDevices();
    this.addLog(dev.name, 'threshold_updated', 'info', `Regla de descanso ${enabled ? 'HABILITADA' : 'DESHABILITADA'} para ${dev.name}`);
    return dev;
  }

  public setDeviceAvailabilityProfile(id: string, profile: AvailabilityProfile): NetworkDevice | null {
    const dev = this.devices.find(d => d.id === id);
    if (!dev) return null;
    dev.availabilityProfile = profile;
    dev.sleepScheduleEnabled = profile === 'scheduled_sleep';
    dev.sleepScheduleTag = profile === 'scheduled_sleep'
      ? 'Perfil 1: Modo Descanso'
      : profile === 'always_active_24_7'
      ? 'Perfil 2: Siempre Activo 24/7'
      : 'Perfil 3: Apagado Variable';
    this.saveDevices();
    this.addLog(dev.name, 'threshold_updated', 'info', `Perfil de disponibilidad cambiado a ${dev.sleepScheduleTag} para ${dev.name}`);
    return dev;
  }

  public setBulkAvailabilityProfile(ids: string[], profile: AvailabilityProfile): { updatedCount: number } {
    let count = 0;
    const tag = profile === 'scheduled_sleep'
      ? 'Perfil 1: Modo Descanso'
      : profile === 'always_active_24_7'
      ? 'Perfil 2: Siempre Activo 24/7'
      : 'Perfil 3: Apagado Variable';

    this.devices.forEach(d => {
      if (ids.includes(d.id)) {
        d.availabilityProfile = profile;
        d.sleepScheduleEnabled = profile === 'scheduled_sleep';
        d.sleepScheduleTag = tag;
        count++;
      }
    });
    if (count > 0) {
      this.saveDevices();
      this.addLog('availability_profiles', 'threshold_updated', 'info', `Perfil de disponibilidad actualizado a "${tag}" para ${count} equipos.`);
    }
    return { updatedCount: count };
  }

  public setBulkSleepSchedule(ids: string[], enabled: boolean): { updatedCount: number } {
    return this.setBulkAvailabilityProfile(ids, enabled ? 'scheduled_sleep' : 'always_active_24_7');
  }

  public setDeviceMaintenance(
    id: string,
    active: boolean,
    options?: { reason?: string; timeoutHours?: number }
  ): NetworkDevice | null {
    const dev = this.devices.find(d => d.id === id);
    if (!dev) return null;

    if (active) {
      dev.isMaintenance = true;
      dev.maintenanceReason = options?.reason || 'Mantenimiento técnico programado';
      dev.maintenanceStartedAt = new Date().toISOString();
      dev.maintenanceTimeoutHours = options?.timeoutHours || 0;
      if (options?.timeoutHours && options.timeoutHours > 0) {
        dev.maintenanceExpiresAt = new Date(Date.now() + options.timeoutHours * 3600 * 1000).toISOString();
      } else {
        dev.maintenanceExpiresAt = undefined;
      }
      dev.status = 'maintenance';
      // Suppress and clear existing alerts for this device
      this.activeAlerts = this.activeAlerts.filter(a => a.deviceId !== dev.id);
      this.addLog(dev.name, 'state_change', 'info', `[Modo Mantenimiento] ACTIVADO para ${dev.name}: ${dev.maintenanceReason}. Alertas pausadas.`);
    } else {
      dev.isMaintenance = false;
      dev.maintenanceReason = undefined;
      dev.maintenanceExpiresAt = undefined;
      dev.maintenanceStartedAt = undefined;
      dev.maintenanceTimeoutHours = undefined;
      dev.status = 'online';
      this.addLog(dev.name, 'state_change', 'info', `[Modo Mantenimiento] DESACTIVADO para ${dev.name}. Monitoreo regular y alertas reactivadas.`);
    }

    this.saveDevices();
    return dev;
  }

  public setBulkMaintenance(
    ids: string[],
    active: boolean,
    options?: { reason?: string; timeoutHours?: number }
  ): { updatedCount: number } {
    let count = 0;
    this.devices.forEach(d => {
      if (ids.includes(d.id)) {
        if (active) {
          d.isMaintenance = true;
          d.maintenanceReason = options?.reason || 'Mantenimiento técnico masivo';
          d.maintenanceStartedAt = new Date().toISOString();
          d.maintenanceTimeoutHours = options?.timeoutHours || 0;
          if (options?.timeoutHours && options.timeoutHours > 0) {
            d.maintenanceExpiresAt = new Date(Date.now() + options.timeoutHours * 3600 * 1000).toISOString();
          } else {
            d.maintenanceExpiresAt = undefined;
          }
          d.status = 'maintenance';
          this.activeAlerts = this.activeAlerts.filter(a => a.deviceId !== d.id);
        } else {
          d.isMaintenance = false;
          d.maintenanceReason = undefined;
          d.maintenanceExpiresAt = undefined;
          d.maintenanceStartedAt = undefined;
          d.maintenanceTimeoutHours = undefined;
          d.status = 'online';
        }
        count++;
      }
    });

    if (count > 0) {
      this.saveDevices();
      this.addLog('maintenance_bulk', 'state_change', 'info', `Modo mantenimiento ${active ? 'ACTIVADO' : 'DESACTIVADO'} para ${count} equipos.`);
    }
    return { updatedCount: count };
  }

  private startBackgroundPoller() {
    this.restartPoller();
  }

  private restartPoller() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    if (this.isPollingActive && this.pollIntervalSeconds > 0) {
      this.pollTimer = setInterval(() => {
        this.pollAll().catch(err => console.error('Poller cycle error:', err));
      }, this.pollIntervalSeconds * 1000);
    }
  }
}

export const deviceStore = new DeviceStore();
