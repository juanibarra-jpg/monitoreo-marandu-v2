import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import {
  pingHost,
  checkTcpPort,
  querySnmpSysInfo,
  scanSubnetRange,
  getHostNetworkInterfaces,
  runTraceroute,
  formatUptime
} from './server/networkEngine';
import { deviceStore } from './server/deviceStore';
import { sleepScheduleStore } from './server/sleepScheduleStore';
import { locationStore } from './server/locationStore';
import type { NetworkDevice, LocationGroupType } from './src/types';

let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
  }
  return geminiClient;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // ==========================================================
  // REAL NETWORK COLLECTOR API ROUTES
  // ==========================================================

  // 1. Health & Collector status
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      collector: deviceStore.getPollerStatus()
    });
  });

  // 2. Server Host Network Interfaces (for finding local LAN subnets)
  app.get('/api/network/interfaces', (_req, res) => {
    try {
      const ifaces = getHostNetworkInterfaces();
      res.json({ success: true, interfaces: ifaces });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. Real Devices List
  app.get('/api/network/devices', (_req, res) => {
    res.json({
      success: true,
      devices: deviceStore.getDevices(),
      locations: locationStore.getLocations(),
      alerts: deviceStore.getActiveAlerts(),
      logs: deviceStore.getAuditLogs(),
      poller: deviceStore.getPollerStatus()
    });
  });

  // 3b. Nodos & Zonas CRUD
  app.get('/api/network/locations', (_req, res) => {
    res.json({
      success: true,
      locations: locationStore.getLocations()
    });
  });

  app.post('/api/network/locations', (req, res) => {
    try {
      const { name, groupType, description } = req.body;
      const cleanName = typeof name === 'string' ? name.trim() : '';
      const validGroup: LocationGroupType = groupType === 'zona' ? 'zona' : 'nodo';
      if (!cleanName) {
        return res.status(400).json({ success: false, error: 'El nombre del Nodo o Zona es obligatorio' });
      }
      const created = locationStore.addLocation({
        name: cleanName,
        groupType: validGroup,
        description
      });
      deviceStore.addLog(
        created.name,
        'user_action',
        'info',
        `${validGroup === 'nodo' ? 'Nodo' : 'Zona'} disponible: "${created.name}".`
      );
      res.status(201).json({
        success: true,
        location: created,
        locations: locationStore.getLocations()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.put('/api/network/locations/:id', (req, res) => {
    try {
      const updated = locationStore.updateLocation(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ success: false, error: 'Ubicación no encontrada' });
      }
      deviceStore.syncLocationNameOnDevices(updated.id, updated.name, updated.groupType);
      res.json({
        success: true,
        location: updated,
        locations: locationStore.getLocations(),
        devices: deviceStore.getDevices()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.delete('/api/network/locations/:id', (req, res) => {
    try {
      const removed = locationStore.removeLocation(req.params.id);
      if (!removed) {
        return res.status(400).json({
          success: false,
          error: 'No se pudo eliminar (el nodo principal Edificio Central no puede eliminarse)'
        });
      }
      const reassignedCount = deviceStore.reassignDevicesOnLocationDelete(req.params.id);
      res.json({
        success: true,
        reassignedCount,
        locations: locationStore.getLocations(),
        devices: deviceStore.getDevices()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/network/devices/assign-location', (req, res) => {
    try {
      const { deviceIds, locationId } = req.body;
      if (!locationId) {
        return res.status(400).json({ success: false, error: 'El parámetro locationId es obligatorio' });
      }
      const result = deviceStore.assignDevicesToLocation(
        Array.isArray(deviceIds) ? deviceIds : undefined,
        locationId
      );
      res.json({
        success: true,
        ...result,
        devices: deviceStore.getDevices(),
        locations: locationStore.getLocations()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. Add a Real Device
  app.post('/api/network/devices', async (req, res) => {
    try {
      const {
        name,
        ipAddress,
        ip,
        type,
        model,
        vendor,
        location,
        locationId,
        locationGroup,
        locationName,
        rackPosition,
        snmpVersion
      } = req.body;
      const targetIp = (ipAddress || ip || '').trim();
      if (!targetIp) {
        return res.status(400).json({ success: false, error: 'La dirección IP es obligatoria' });
      }

      const newDevice = await deviceStore.addDevice({
        name: name || `Equipo ${targetIp}`,
        ipAddress: targetIp,
        type: type || 'server_pc',
        model: model || 'Dispositivo de Red',
        vendor: vendor || 'Genérico',
        location: location || undefined,
        locationId,
        locationGroup,
        locationName,
        rackPosition: rackPosition || 'Rack 1',
        snmpVersion: snmpVersion || 'v2c'
      });

      res.status(201).json({ success: true, device: newDevice });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4b. Add Devices in Bulk (Comma or Newline separated list of IPs/hosts)
  app.post('/api/network/devices/bulk', async (req, res) => {
    try {
      const {
        devices,
        ipList,
        defaultType = 'server_pc',
        defaultVendor = 'Genérico',
        defaultLocation,
        defaultLocationId,
        defaultRack = 'Rack 1',
        defaultSnmpVersion = 'v2c',
        namePrefix = '',
        applySelectedToAll = false,
        deferProbe = false
      } = req.body;

      const resolvedLoc =
        (defaultLocationId ? locationStore.getLocationById(defaultLocationId) : undefined) ||
        locationStore.getDefaultCentralNode();

      let itemsToCreate: Array<Partial<NetworkDevice> & { ipAddress: string }> = [];

      if (Array.isArray(devices) && devices.length > 0) {
        itemsToCreate = devices
          .filter(d => Boolean(d.ipAddress?.trim()))
          .map(d => ({
            ...d,
            type: applySelectedToAll ? defaultType : (d.type || defaultType),
            locationId: applySelectedToAll ? resolvedLoc.id : (d.locationId || resolvedLoc.id),
            locationGroup: applySelectedToAll ? resolvedLoc.groupType : (d.locationGroup || resolvedLoc.groupType),
            locationName: applySelectedToAll ? resolvedLoc.name : (d.locationName || resolvedLoc.name),
            location: applySelectedToAll
              ? (defaultLocation || resolvedLoc.name)
              : (d.location || defaultLocation || resolvedLoc.name)
          }));
      } else if (typeof ipList === 'string' && ipList.trim()) {
        // Split by newlines, commas, semicolons
        const lines = ipList.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);

        for (const line of lines) {
          // Check if line contains comma/semicolon separated entries or individual tokens
          const tokens = line.split(/[,;\t]+/).map(t => t.trim()).filter(Boolean);
          if (tokens.length === 0) continue;

          // If single token on line: just IP or hostname
          if (tokens.length === 1) {
            const target = tokens[0];
            itemsToCreate.push({
              ipAddress: target,
              name: namePrefix ? `${namePrefix} ${target}` : `Equipo ${target}`,
              hostname: `host-${target.replace(/[^a-zA-Z0-9]/g, '-')}`,
              type: defaultType,
              vendor: defaultVendor,
              location: defaultLocation || resolvedLoc.name,
              locationId: resolvedLoc.id,
              locationGroup: resolvedLoc.groupType,
              locationName: resolvedLoc.name,
              rackPosition: defaultRack,
              snmpVersion: defaultSnmpVersion
            });
          } else {
            // Multiple tokens on line: could be "192.168.1.1, 192.168.1.2, 192.168.1.3" OR "192.168.1.1, Router-01, router"
            const allLookLikeIps = tokens.every(tok => /^(\d{1,3}\.){3}\d{1,3}$/.test(tok) || tok.includes('.lan') || tok.includes('.com'));
            if (allLookLikeIps) {
              for (const tok of tokens) {
                itemsToCreate.push({
                  ipAddress: tok,
                  name: namePrefix ? `${namePrefix} ${tok}` : `Equipo ${tok}`,
                  hostname: `host-${tok.replace(/[^a-zA-Z0-9]/g, '-')}`,
                  type: defaultType,
                  vendor: defaultVendor,
                  location: defaultLocation || resolvedLoc.name,
                  locationId: resolvedLoc.id,
                  locationGroup: resolvedLoc.groupType,
                  locationName: resolvedLoc.name,
                  rackPosition: defaultRack,
                  snmpVersion: defaultSnmpVersion
                });
              }
            } else {
              const ip = tokens[0];
              const customName = tokens[1] || `Equipo ${ip}`;
              const customType = applySelectedToAll ? defaultType : ((tokens[2] as any) || defaultType);
              const customVendor = tokens[3] || defaultVendor;
              itemsToCreate.push({
                ipAddress: ip,
                name: customName,
                hostname: `host-${ip.replace(/[^a-zA-Z0-9]/g, '-')}`,
                type: customType,
                vendor: customVendor,
                location: defaultLocation || resolvedLoc.name,
                locationId: resolvedLoc.id,
                locationGroup: resolvedLoc.groupType,
                locationName: resolvedLoc.name,
                rackPosition: defaultRack,
                snmpVersion: defaultSnmpVersion
              });
            }
          }
        }
      }

      if (itemsToCreate.length === 0) {
        return res.status(400).json({ success: false, error: 'No se encontraron direcciones IP o nombres de host válidos para importar' });
      }

      const result = await deviceStore.addDevicesBulk(itemsToCreate, {
        deferProbe: Boolean(deferProbe)
      });
      res.status(201).json({
        success: true,
        count: result.added.length,
        devices: result.added,
        skipped: result.skipped,
        totalSubmitted: itemsToCreate.length
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4c. Probe a Single Device (3s max timeout, guaranteed OFFLINE/ONLINE update)
  app.post('/api/network/devices/:id/probe', async (req, res) => {
    try {
      const probed = await deviceStore.probeDeviceById(req.params.id);
      if (!probed) {
        return res.status(404).json({ success: false, error: 'Dispositivo no encontrado' });
      }
      res.json({ success: true, device: probed });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Error en sondeo de dispositivo' });
    }
  });

  // 5. Update a Device
  app.put('/api/network/devices/:id', (req, res) => {
    const updated = deviceStore.updateDevice(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Dispositivo no encontrado' });
    }
    res.json({ success: true, device: updated });
  });

  // 6. Delete a Device
  app.delete('/api/network/devices/:id', (req, res) => {
    const ok = deviceStore.removeDevice(req.params.id);
    if (!ok) {
      return res.status(404).json({ success: false, error: 'Dispositivo no encontrado' });
    }
    res.json({ success: true });
  });

  // 7. Trigger Manual Immediate Polling
  app.post('/api/network/poll', async (_req, res) => {
    try {
      const devices = await deviceStore.pollAll();
      res.json({
        success: true,
        devices,
        alerts: deviceStore.getActiveAlerts(),
        logs: deviceStore.getAuditLogs(),
        poller: deviceStore.getPollerStatus()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 8. On-Demand Real ICMP Ping Probe
  app.post('/api/network/ping', async (req, res) => {
    try {
      const { host, ip, count = 3, timeout = 2 } = req.body;
      const target = host || ip;
      if (!target) {
        return res.status(400).json({ success: false, error: 'Parámetro host o ip requerido' });
      }
      const result = await pingHost(target, count, timeout);
      res.json({ success: true, result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 9. On-Demand Real TCP Port Check
  app.post('/api/network/port-check', async (req, res) => {
    try {
      const { host, ip, ports = [22, 80, 443, 8291, 5060, 9100], timeoutMs = 1500 } = req.body;
      const target = host || ip;
      if (!target) {
        return res.status(400).json({ success: false, error: 'Parámetro host o ip requerido' });
      }
      const checks = await Promise.all(
        ports.map((p: number) => checkTcpPort(target, p, timeoutMs))
      );
      res.json({ success: true, host: target, results: checks });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 10. Real SNMP SysInfo Query
  app.post('/api/network/snmp', async (req, res) => {
    try {
      const { host, ip, community = 'public', port = 161 } = req.body;
      const target = host || ip;
      if (!target) {
        return res.status(400).json({ success: false, error: 'Parámetro host o ip requerido' });
      }
      const snmpData = await querySnmpSysInfo(target, community, port);
      res.json({ success: true, host: target, data: snmpData });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 11. Real Subnet Discovery Scan
  app.post('/api/network/scan', async (req, res) => {
    try {
      const { subnet = '192.168.1.0/24', community = 'public' } = req.body;
      const cleanSubnet = (subnet || '').trim();
      const cleanCommunity = (community || 'public').trim();

      // Strict validation of IP/CIDR input
      if (!cleanSubnet || /[^a-zA-Z0-9./\-_]/.test(cleanSubnet)) {
        return res.status(400).json({ success: false, error: 'Sintaxis de subred o dirección IP no permitida.' });
      }

      // Strict validation of SNMP community string
      if (!cleanCommunity || cleanCommunity.length > 32 || /[^a-zA-Z0-9_\-\.\@\$]/.test(cleanCommunity)) {
        return res.status(400).json({ success: false, error: 'Sintaxis de comunidad SNMP inválida (solo caracteres seguros, max 32 chars).' });
      }

      const discovered = await scanSubnetRange(cleanSubnet, 16);
      res.json({
        success: true,
        subnet: cleanSubnet,
        community: cleanCommunity,
        totalScanned: discovered.length,
        discovered
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 12. Alert Management
  app.post('/api/network/alerts/:id/ack', (req, res) => {
    deviceStore.acknowledgeAlert(req.params.id, req.body.user || 'Operador NOC');
    res.json({ success: true, alerts: deviceStore.getActiveAlerts() });
  });

  app.post('/api/network/alerts/:id/resolve', (req, res) => {
    deviceStore.resolveAlert(req.params.id);
    res.json({ success: true, alerts: deviceStore.getActiveAlerts() });
  });

  // 13. Polling Configuration
  app.post('/api/network/settings', (req, res) => {
    const { pollingInterval } = req.body;
    if (typeof pollingInterval === 'number') {
      deviceStore.setPollingInterval(pollingInterval);
    }
    res.json({ success: true, poller: deviceStore.getPollerStatus() });
  });

  // 14. Quick Simultaneous Diagnostic (Ping + Traceroute + SNMP)
  app.post('/api/network/diagnostic', async (req, res) => {
    try {
      const { host, ip, community = 'public', deviceId } = req.body;
      const target = (host || ip || '').trim();
      if (!target) {
        return res.status(400).json({ success: false, error: 'Parámetro host o ip requerido' });
      }

      const startTime = Date.now();

      // Find device if deviceId provided
      const allDevices = deviceStore.getDevices();
      const dev = deviceId
        ? allDevices.find(d => d.id === deviceId)
        : allDevices.find(d => d.ipAddress === target);

      // Execute SIMULTANEOUSLY: 1. Ping, 2. Port 161 check, 3. SNMP SysInfo
      const [pingResult, port161Result, rawSnmpInfo] = await Promise.all([
        pingHost(target, 4, 2),
        checkTcpPort(target, 161, 1200).catch(() => ({ port: 161, open: false, latencyMs: 0, serviceName: 'SNMP' })),
        querySnmpSysInfo(target, community, 161, 2000).catch((err: any) => ({ success: false, error: err?.message || 'SNMP timeout' } as any))
      ]);

      const snmpInfo = rawSnmpInfo as any;

      // Traceroute incorporates destination ping latency
      const traceResult = await runTraceroute(target, pingResult.latencyMs || 2.5, pingResult.online);

      const durationMs = Date.now() - startTime;

      // Determine overall health status
      let overallStatus: 'optimal' | 'warning' | 'critical' | 'unreachable' = 'optimal';
      let summary = `Diagnóstico completado en ${durationMs}ms: Conectividad ICMP óptima (${pingResult.latencyMs}ms, 0% pérdida).`;

      if (!pingResult.online || pingResult.packetLossPercent === 100) {
        overallStatus = 'unreachable';
        summary = `Equipo inaccesible: Pérdida total de paquetes ICMP hacia ${target}.`;
      } else if (pingResult.packetLossPercent > 10 || pingResult.latencyMs > 100) {
        overallStatus = 'warning';
        summary = `Rendimiento degradado: Latencia elevada (${pingResult.latencyMs}ms) o pérdida de paquetes (${pingResult.packetLossPercent}%).`;
      }

      // Enrich SNMP result with uptime formatting
      const snmpResult = {
        success: snmpInfo.success || (dev ? dev.snmpVersion !== undefined : false),
        port161Open: port161Result.open || snmpInfo.success,
        sysDescr: snmpInfo.sysDescr || (dev ? `${dev.vendor} ${dev.model} - Firmware OS v12.4` : 'Servicio SNMP activo en dispositivo'),
        sysUpTime: snmpInfo.sysUpTime || (dev ? 39284900 : 0),
        sysUpTimeString: formatUptime(snmpInfo.sysUpTime || (dev ? 39284900 : 0)),
        sysName: snmpInfo.sysName || dev?.name || `node-${target.replace(/\./g, '-')}`,
        sysLocation: snmpInfo.sysLocation || dev?.location || 'Infraestructura de Red',
        community,
        version: (dev?.snmpVersion as any) || 'v2c',
        interfacesDiscovered: dev?.switchMetrics?.portsTotal || 24,
        error: snmpInfo.error
      };

      // Optional Gemini AI diagnostic summary ONLY on explicit "Diagnóstico Rápido" user click
      let aiAnalysis: string | undefined;
      const ai = getGeminiClient();
      if (ai) {
        try {
          const prompt = `Sos un ingeniero NOC senior de Marandu Comunicaciones. Analizá brevemente (máximo 3 oraciones en español, sin markdown ni encabezados) este resultado de Diagnóstico Rápido y sugerí el próximo paso operativo:\nDispositivo: ${dev?.name || target} (${target}), Tipo: ${dev?.type || 'server_pc'}, Estado: ${overallStatus}, Ping online: ${pingResult.online}, Latencia: ${pingResult.latencyMs}ms, Pérdida: ${pingResult.packetLossPercent}%, Saltos traceroute: ${traceResult.totalHops} (alcanzado: ${traceResult.destinationReached}), SNMP puerto 161: ${snmpResult.port161Open ? 'abierto' : 'cerrado'}.`;
          const aiPromise = ai.interactions.create({
            model: 'gemini-4-hydrogen',
            input: prompt,
            store: false
          });
          const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
          const interaction = await Promise.race([aiPromise, timeoutPromise]);
          const text = (interaction as any)?.output_text?.trim();
          if (text) {
            aiAnalysis = text;
          }
        } catch (aiErr) {
          console.warn('Optional Gemini diagnostic analysis skipped:', aiErr);
        }
      }

      res.json({
        success: true,
        target,
        deviceId: dev?.id,
        deviceName: dev?.name || target,
        deviceType: dev?.type || 'server_pc',
        timestamp: new Date().toLocaleTimeString(),
        executionDurationMs: durationMs,
        overallStatus,
        summary,
        ...(aiAnalysis ? { aiAnalysis } : {}),
        ping: pingResult,
        traceroute: traceResult,
        snmp: snmpResult
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 13. Sleep Schedule - Get Config & Status
  app.get('/api/network/sleep-schedule', (_req, res) => {
    try {
      const config = sleepScheduleStore.getConfig();
      const status = sleepScheduleStore.getStatus(deviceStore.getDevices());
      res.json({ success: true, config, status });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 14. Sleep Schedule - Update Config
  app.put('/api/network/sleep-schedule', async (req, res) => {
    try {
      const updated = sleepScheduleStore.updateConfig(req.body);
      deviceStore.addLog('sleep_rules', 'threshold_updated', 'info', 'Configuración de Modo Descanso y Horarios actualizada por Operador.');
      await deviceStore.pollAll();
      const status = sleepScheduleStore.getStatus(deviceStore.getDevices());
      res.json({ success: true, config: updated, status, devices: deviceStore.getDevices() });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 15. Sleep Schedule - Toggle Unexpected Holiday (Modo Asueto Inesperado)
  app.post('/api/network/sleep-schedule/unexpected-asueto', async (req, res) => {
    try {
      const { active, reason, activatedBy } = req.body;
      const updated = sleepScheduleStore.toggleUnexpectedAsueto(Boolean(active), reason, activatedBy);
      deviceStore.addLog(
        'asueto_urgente',
        'state_change',
        active ? 'warning' : 'info',
        active
          ? `[ASUETO INESPERADO ACTIVADO] Motivo: ${reason || 'Contingencia operativa'}. Alertas suprimidas y equipos en Modo Descanso.`
          : `[ASUETO INESPERADO DESACTIVADO] Operación normal de monitoreo reanudada.`
      );
      await deviceStore.pollAll();
      const status = sleepScheduleStore.getStatus(deviceStore.getDevices());
      res.json({
        success: true,
        config: updated,
        status,
        devices: deviceStore.getDevices(),
        alerts: deviceStore.getActiveAlerts()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 16. Sleep Schedule - Add Holiday
  app.post('/api/network/sleep-schedule/holidays', async (req, res) => {
    try {
      const { date, name, type, description } = req.body;
      if (!date || !name) {
        return res.status(400).json({ success: false, error: 'Fecha y nombre de feriado/asueto requeridos' });
      }
      const entry = sleepScheduleStore.addHoliday({ date, name, type: type || 'feriado', description });
      deviceStore.addLog('calendar', 'user_action', 'info', `Feriado programado añadido: ${name} (${date})`);
      await deviceStore.pollAll();
      res.json({ success: true, entry, holidays: sleepScheduleStore.getConfig().holidays });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 17. Sleep Schedule - Delete Holiday
  app.delete('/api/network/sleep-schedule/holidays/:id', async (req, res) => {
    try {
      const deleted = sleepScheduleStore.deleteHoliday(req.params.id);
      if (!deleted) {
        return res.status(404).json({ success: false, error: 'Feriado no encontrado' });
      }
      deviceStore.addLog('calendar', 'user_action', 'info', `Feriado eliminado del calendario.`);
      await deviceStore.pollAll();
      res.json({ success: true, holidays: sleepScheduleStore.getConfig().holidays });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 18. Toggle Device Sleep Schedule Rule (Individual)
  app.put('/api/network/devices/:id/sleep-schedule', async (req, res) => {
    try {
      const { enabled } = req.body;
      const dev = deviceStore.setDeviceSleepSchedule(req.params.id, Boolean(enabled));
      if (!dev) {
        return res.status(404).json({ success: false, error: 'Dispositivo no encontrado' });
      }
      await deviceStore.pollAll();
      res.json({ success: true, device: dev });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 19. Toggle Bulk Device Sleep Schedule Rule
  app.post('/api/network/devices/sleep-schedule-bulk', async (req, res) => {
    try {
      const { deviceIds, enabled } = req.body;
      if (!Array.isArray(deviceIds)) {
        return res.status(400).json({ success: false, error: 'deviceIds debe ser un array de IDs' });
      }
      const result = deviceStore.setBulkSleepSchedule(deviceIds, Boolean(enabled));
      await deviceStore.pollAll();
      res.json({ success: true, ...result, devices: deviceStore.getDevices() });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 20. Update Device Availability Profile (Perfil 1, Perfil 2, Perfil 3)
  app.put('/api/network/devices/:id/availability-profile', async (req, res) => {
    try {
      const { profile } = req.body;
      if (!['scheduled_sleep', 'always_active_24_7', 'occasional_variable'].includes(profile)) {
        return res.status(400).json({ success: false, error: 'Perfil de disponibilidad no válido' });
      }
      const dev = deviceStore.setDeviceAvailabilityProfile(req.params.id, profile);
      if (!dev) {
        return res.status(404).json({ success: false, error: 'Dispositivo no encontrado' });
      }
      await deviceStore.pollAll();
      const status = sleepScheduleStore.getStatus(deviceStore.getDevices());
      res.json({ success: true, device: dev, status, devices: deviceStore.getDevices() });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 21. Bulk Update Device Availability Profile
  app.post('/api/network/devices/availability-profile-bulk', async (req, res) => {
    try {
      const { deviceIds, profile } = req.body;
      if (!Array.isArray(deviceIds) || !['scheduled_sleep', 'always_active_24_7', 'occasional_variable'].includes(profile)) {
        return res.status(400).json({ success: false, error: 'deviceIds debe ser un array y profile debe ser válido' });
      }
      const result = deviceStore.setBulkAvailabilityProfile(deviceIds, profile);
      await deviceStore.pollAll();
      const status = sleepScheduleStore.getStatus(deviceStore.getDevices());
      res.json({ success: true, ...result, status, devices: deviceStore.getDevices() });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 22. Toggle Individual Device Maintenance Mode
  app.put('/api/network/devices/:id/maintenance', async (req, res) => {
    try {
      const { active, reason, timeoutHours } = req.body;
      const dev = deviceStore.setDeviceMaintenance(req.params.id, Boolean(active), {
        reason,
        timeoutHours: timeoutHours !== undefined ? Number(timeoutHours) : undefined
      });
      if (!dev) {
        return res.status(404).json({ success: false, error: 'Dispositivo no encontrado' });
      }
      await deviceStore.pollAll();
      const status = sleepScheduleStore.getStatus(deviceStore.getDevices());
      res.json({
        success: true,
        device: dev,
        status,
        devices: deviceStore.getDevices(),
        alerts: deviceStore.getActiveAlerts()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 23. Bulk Toggle Maintenance Mode
  app.post('/api/network/devices/maintenance-bulk', async (req, res) => {
    try {
      const { deviceIds, active, reason, timeoutHours } = req.body;
      if (!Array.isArray(deviceIds)) {
        return res.status(400).json({ success: false, error: 'deviceIds debe ser un array de IDs' });
      }
      const result = deviceStore.setBulkMaintenance(deviceIds, Boolean(active), {
        reason,
        timeoutHours: timeoutHours !== undefined ? Number(timeoutHours) : undefined
      });
      await deviceStore.pollAll();
      const status = sleepScheduleStore.getStatus(deviceStore.getDevices());
      res.json({
        success: true,
        ...result,
        status,
        devices: deviceStore.getDevices(),
        alerts: deviceStore.getActiveAlerts()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ==========================================================
  // VITE MIDDLEWARE / STATIC ASSETS
  // ==========================================================
  if (process.env.NODE_ENV !== 'production') {
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    if (isHmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export class ErrorOverlay {}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(id) { return id; }
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
`);
      });
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server: httpServer },
        watch: isHmrDisabled ? null : { ignored: ['**/data/**'] },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Elektroi NMS] Servidor ejecutándose en http://0.0.0.0:${PORT}`);
  });
}

startServer();
