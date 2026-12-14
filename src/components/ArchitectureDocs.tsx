import React, { useState } from 'react';
import {
  Server,
  Database,
  Cpu,
  Layers,
  Network,
  Shield,
  Clock,
  Terminal,
  Copy,
  Check,
  Zap,
  ArrowRight,
  GitBranch,
  Radio,
  FileCode2,
  CheckCircle2
} from 'lucide-react';

export const ArchitectureDocs: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'architecture' | 'database' | 'mvp_guide'>('architecture');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const sqlSchemaCode = `-- ==========================================================
-- ELEKTROI NMS - ESQUEMA RELACIONAL Y SERIES TEMPORALES
-- Motor: PostgreSQL 16 + Extensión TimescaleDB
-- ==========================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "timescaledb";

-- 1. CATÁLOGO PRINCIPAL DE DISPOSITIVOS
CREATE TABLE devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    hostname VARCHAR(128) NOT NULL UNIQUE,
    display_name VARCHAR(128) NOT NULL,
    ip_address INET NOT NULL UNIQUE,
    mac_address MACADDR,
    device_type VARCHAR(32) NOT NULL, -- 'switch_router', 'server_pc', 'ip_phone', 'printer', 'ups'
    vendor VARCHAR(64),
    model VARCHAR(64),
    location VARCHAR(128),
    rack_position VARCHAR(64),
    snmp_version VARCHAR(8) DEFAULT 'v2c', -- 'v2c', 'v3'
    snmp_community VARCHAR(64) DEFAULT 'public',
    snmp_v3_user VARCHAR(64),
    snmp_v3_auth_proto VARCHAR(16),       -- 'SHA256', 'MD5'
    snmp_v3_auth_key VARCHAR(128),
    snmp_v3_priv_proto VARCHAR(16),       -- 'AES128', 'DES'
    snmp_v3_priv_key VARCHAR(128),
    status VARCHAR(16) DEFAULT 'online', -- 'online', 'warning', 'critical', 'offline'
    is_active BOOLEAN DEFAULT TRUE,
    polling_interval_sec INT DEFAULT 30,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. PUERTOS E INTERFACES DE RED (SWITCHES & ROUTERS)
CREATE TABLE network_interfaces (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    if_index INT NOT NULL,               -- OID ifIndex
    if_name VARCHAR(64) NOT NULL,        -- ej: 'GigabitEthernet1/0/1'
    if_alias VARCHAR(128),               -- Descripción dada por el operador
    if_speed_bps BIGINT,
    if_admin_status INT,                 -- 1: Up, 2: Down, 3: Testing
    if_oper_status INT,                  -- 1: Up, 2: Down
    vlan_id INT DEFAULT 1,
    is_monitored BOOLEAN DEFAULT TRUE,
    UNIQUE(device_id, if_index)
);

-- 3. SERVICIOS MONITOREADOS EN SERVIDORES (HTTP, DNS, DB, SSH)
CREATE TABLE server_services (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    service_name VARCHAR(64) NOT NULL,
    check_type VARCHAR(16) NOT NULL,     -- 'TCP', 'UDP', 'HTTP', 'HTTPS'
    port INT NOT NULL,
    expected_status_code INT DEFAULT 200,
    check_interval_sec INT DEFAULT 15,
    status VARCHAR(16) DEFAULT 'running',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. TELEMETRÍA Y MÉTRICAS (HYPERTABLE TIMESCALEDB)
-- Registra millones de métricas por minuto optimizado con particionado temporal y compresión
CREATE TABLE device_metrics_timeseries (
    time TIMESTAMPTZ NOT NULL,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    metric_name VARCHAR(64) NOT NULL,    -- 'cpu_percent', 'ram_percent', 'ping_rtt_ms', 'ups_battery_pct', 'toner_black_pct'
    metric_value DOUBLE PRECISION NOT NULL,
    tags JSONB DEFAULT '{}'              -- ej: {"interface": "Gi1/0/1", "direction": "rx"}
);

-- Convertir en Hypertable de TimescaleDB particionada cada 1 día
SELECT create_hypertable('device_metrics_timeseries', 'time', chunk_time_interval => INTERVAL '1 day');

-- Política de retención (eliminar datos crudos de más de 90 días)
SELECT add_retention_policy('device_metrics_timeseries', INTERVAL '90 days');

-- Política de compresión por columnas después de 7 días (ahorro del 90% en disco)
ALTER TABLE device_metrics_timeseries SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'device_id, metric_name'
);
SELECT add_compression_policy('device_metrics_timeseries', INTERVAL '7 days');

-- 5. REGLAS DE UMBRALES Y DISPARADORES
CREATE TABLE alert_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_name VARCHAR(128) NOT NULL,
    device_type VARCHAR(32) NOT NULL,
    metric_name VARCHAR(64) NOT NULL,
    operator VARCHAR(4) NOT NULL,         -- '>', '<', '==', '!='
    threshold_value DOUBLE PRECISION NOT NULL,
    severity VARCHAR(16) NOT NULL,        -- 'critical', 'warning', 'info'
    consecutive_breaches INT DEFAULT 2,   -- Evitar falsos positivos
    is_enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. INCIDENTES Y ALERTAS ACTIVAS
CREATE TABLE active_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    rule_id UUID REFERENCES alert_rules(id),
    severity VARCHAR(16) NOT NULL,
    title VARCHAR(128) NOT NULL,
    description TEXT,
    measured_value VARCHAR(64),
    triggered_at TIMESTAMPTZ DEFAULT NOW(),
    acknowledged BOOLEAN DEFAULT FALSE,
    acknowledged_by VARCHAR(64),
    acknowledged_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ
);

-- 7. AUDITORÍA DE EVENTOS Y LOGS SYS
CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    device_id UUID REFERENCES devices(id),
    source VARCHAR(64) NOT NULL,
    event_type VARCHAR(32) NOT NULL,
    severity VARCHAR(16) NOT NULL,
    message TEXT NOT NULL,
    metadata JSONB
);

-- Índices estratégicos para dashboards y reportes de alta velocidad
CREATE INDEX idx_devices_ip ON devices(ip_address);
CREATE INDEX idx_devices_status ON devices(status);
CREATE INDEX idx_active_alerts_unresolved ON active_alerts(device_id) WHERE resolved_at IS NULL;
CREATE INDEX idx_metrics_query ON device_metrics_timeseries(device_id, metric_name, time DESC);`;

  return (
    <div className="space-y-4">
      {/* Top Selector Banner */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
              <Terminal className="w-4 h-4 text-[#141414]" />
              <span>Arquitectura de Software & Especificación de Producción</span>
            </h2>
            <p className="text-xs text-[#555555] font-serif mt-0.5">
              Diseño integral para un NMS de alta escalabilidad (10,000+ dispositivos sin saturar la red).
            </p>
          </div>

          <div className="flex items-center gap-1 bg-[#EAE9E5] p-1 rounded-sm border border-[#141414]/30 text-xs overflow-x-auto no-scrollbar max-w-full">
            <button
              onClick={() => setActiveSection('architecture')}
              className={`px-3 py-1 rounded-sm font-serif font-bold transition-all whitespace-nowrap shrink-0 ${
                activeSection === 'architecture'
                  ? 'bg-[#141414] text-[#FFFFFF]'
                  : 'text-[#141414] hover:bg-[#FFFFFF]'
              }`}
            >
              1. Arquitectura Backend
            </button>
            <button
              onClick={() => setActiveSection('database')}
              className={`px-3 py-1 rounded-sm font-serif font-bold transition-all whitespace-nowrap shrink-0 ${
                activeSection === 'database'
                  ? 'bg-[#141414] text-[#FFFFFF]'
                  : 'text-[#141414] hover:bg-[#FFFFFF]'
              }`}
            >
              2. Modelo de Datos SQL
            </button>
            <button
              onClick={() => setActiveSection('mvp_guide')}
              className={`px-3 py-1 rounded-sm font-serif font-bold transition-all whitespace-nowrap shrink-0 ${
                activeSection === 'mvp_guide'
                  ? 'bg-[#141414] text-[#FFFFFF]'
                  : 'text-[#141414] hover:bg-[#FFFFFF]'
              }`}
            >
              3. Guía Paso a Paso MVP
            </button>
          </div>
        </div>
      </div>

      {/* 1. BACKEND POLLING ARCHITECTURE */}
      {activeSection === 'architecture' && (
        <div className="space-y-4">
          {/* Strategy card: How to poll without saturating the network */}
          <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-3">
            <h3 className="text-xs font-serif font-bold text-[#141414] flex items-center space-x-2">
              <Zap className="w-4 h-4 text-[#8C5302]" />
              <span>¿Cómo manejar el Polling / Escaneo continuo sin saturar la red?</span>
            </h3>
            <p className="text-xs text-[#555555] font-serif leading-relaxed">
              El principal error en los NMS tradicionales es lanzar consultas SNMP e ICMP de forma secuencial y bloqueante, o enviar miles de paquetes UDP al mismo segundo provocando micro-ráfagas (microbursts) que saturan los buffers de los switches intermedios y provocan falsos positivos por caída de paquetes (packet drop).
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
              <div className="bg-[#F6F5F2] p-3 rounded-sm border border-[#141414] space-y-1.5">
                <div className="flex items-center space-x-1.5 text-[#141414] font-serif font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Sondeo Escalonado con Jitter</span>
                </div>
                <p className="text-[#555555] text-[11px] font-serif leading-relaxed">
                  En lugar de consultar todos los dispositivos a las :00 segundos exactos, se divide la población de IPs en buckets distribuidos uniformemente a lo largo del intervalo de 30 o 60 segundos, sumando un jitter pseudoaleatorio de ±500ms para aplanar completamente la curva de tráfico UDP/ICMP.
                </p>
              </div>

              <div className="bg-[#F6F5F2] p-3 rounded-sm border border-[#141414] space-y-1.5">
                <div className="flex items-center space-x-1.5 text-[#0A5C28] font-serif font-bold">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Sondeo en 2 Niveles (Fast vs Slow)</span>
                </div>
                <p className="text-[#555555] text-[11px] font-serif leading-relaxed">
                  <strong>Nivel 1 (Fast Polling - 10s):</strong> ICMP Ping ultra-ligero (un solo paquete de 64 bytes) para detectar estado de disponibilidad (Up/Down) y RTT.<br />
                  <strong>Nivel 2 (Deep SNMP Walk - 60s o 300s):</strong> Consulta de contadores pesados (Octetos de interfaces, CPU, RAM, tóner, batería).
                </p>
              </div>

              <div className="bg-[#F6F5F2] p-3 rounded-sm border border-[#141414] space-y-1.5">
                <div className="flex items-center space-x-1.5 text-[#141414] font-serif font-bold">
                  <Network className="w-3.5 h-3.5" />
                  <span>SNMP BulkGet y Concurrencia Limitada</span>
                </div>
                <p className="text-[#555555] text-[11px] font-serif leading-relaxed">
                  Utilizar <code className="font-mono text-[#141414] bg-[#EAE9E5] px-1 py-0.5 rounded-sm">GetBulkRequest</code> (SNMP v2c/v3) en lugar de <code className="font-mono text-[#141414] bg-[#EAE9E5] px-1 py-0.5 rounded-sm">GetNextRequest</code> iterativo. Con una ventana de concurrencia acotada (ej: semáforo de 50 workers concurrentes por interfaz de red física).
                </p>
              </div>
            </div>
          </div>

          {/* Architecture Topology Diagram */}
          <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-3">
            <h3 className="text-xs font-serif font-bold text-[#141414] flex items-center space-x-2">
              <GitBranch className="w-4 h-4 text-[#141414]" />
              <span>Diagrama de Bloques Arquitectónico (Backend Distribuido)</span>
            </h3>

            <div className="bg-[#F6F5F2] p-3 rounded-sm border border-[#141414] font-mono text-[11px] text-[#141414] overflow-x-auto">
              <pre className="leading-tight">
{`+---------------------------------------------------------------------------------------------+
|                                    NOC FRONTEND (React + Vite)                              |
|   Dashboard en Vivo (WebSockets) | Inspección de Puertos | Alertas | Descubrimiento Subnet  |
+---------------------------------------------------------------------------------------------+
                                              ▲
                                              │ HTTP / WebSocket (Socket.io / ws)
                                              ▼
+---------------------------------------------------------------------------------------------+
|                               API GATEWAY / CONTROL PLANE (Node.js / FastAPI)               |
|            Gestión de Inventario | Reglas de Alerta | Disparador de Descubrimiento          |
+---------------------------------------------------------------------------------------------+
               ▲                                                             ▲
               │ Publica tareas / Eventos                                    │ Consulta series
               ▼                                                             ▼
+-----------------------------+                             +---------------------------------+
|   REDIS QUEUE (BullMQ/Celery)|                             |      TIMESCALEDB / POSTGRESQL   |
|  - icmp_fast_poll_queue     |                             |  - Hypertable: device_metrics   |
|  - snmp_deep_walk_queue     |                             |  - Relacional: devices, alerts  |
|  - discovery_cidr_queue     |                             |  - Retención & Compresión Auto  |
+-----------------------------+                             +---------------------------------+
               ▲
               │ Consume tareas con Rate Limiting (Tokens de Leaky Bucket)
               ▼
+---------------------------------------------------------------------------------------------+
|                          POLLEADOR DISTRIBUIDO (POLLER WORKERS)                             |
|  - Worker ICMP: Raw Sockets no bloqueantes (Ping Sweep)                                     |
|  - Worker SNMP: net-snmp (Node) / pysnmp (Python) con GetBulkRequest (.1.3.6.1.2.1)         |
|  - Worker TCP: Handshake a servicios (HTTP/S, Port 5432, Port 53, Port 5060)               |
|  - Syslog & SNMP Trap Listener (UDP 514 / UDP 162) para alertas instantáneas pasivas       |
+---------------------------------------------------------------------------------------------+
                                              │
                      ICMP / SNMP v2c-v3 / TCP Syn Probe / Syslog UDP
                                              ▼
+---------------------------------------------------------------------------------------------+
|                               INFRAESTRUCTURA DE RED MONITOREADA                             |
|    Switches Cisco/Aruba   |   Servidores Linux/Win   |  VoIP PBX  |  Impresoras  |  UPS APC |
+---------------------------------------------------------------------------------------------+`}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* 2. SQL DATA MODEL */}
      {activeSection === 'database' && (
        <div className="space-y-4">
          <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
                  <Database className="w-4 h-4 text-[#141414]" />
                  <span>Modelo Relacional + Series Temporales (PostgreSQL + TimescaleDB)</span>
                </h3>
                <p className="text-xs text-[#555555] font-serif mt-0.5">
                  DDL listo para producción con soporte para compresión columnar e índices de alta velocidad.
                </p>
              </div>

              <button
                onClick={() => handleCopy(sqlSchemaCode, 'sql-schema')}
                className="px-3 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] text-xs font-serif font-bold rounded-sm flex items-center space-x-1.5 transition-all self-start sm:self-auto border border-[#141414]"
              >
                {copiedCode === 'sql-schema' ? <Check className="w-3.5 h-3.5 text-[#E2F7E8]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode === 'sql-schema' ? '¡Copiado!' : 'Copiar Script SQL'}</span>
              </button>
            </div>

            <div className="bg-[#F6F5F2] p-3 rounded-sm border border-[#141414] font-mono text-[11px] text-[#141414] overflow-x-auto max-h-[500px]">
              <pre>{sqlSchemaCode}</pre>
            </div>
          </div>
        </div>
      )}

      {/* 3. STEP-BY-STEP MVP GUIDE */}
      {activeSection === 'mvp_guide' && (
        <div className="space-y-4">
          <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-5">
            <div>
              <h3 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-[#0A5C28]" />
                <span>Hoja de Ruta Paso a Paso: Construcción del MVP de Monitoreo</span>
              </h3>
              <p className="text-xs text-[#555555] font-serif mt-0.5">
                Fases recomendadas para implementar el backend priorizando el motor de descubrimiento y sondeo sin fricción.
              </p>
            </div>

            {/* Step 1 */}
            <div className="border-l-2 border-[#141414] pl-3.5 space-y-1.5">
              <span className="text-[11px] font-mono font-bold text-[#141414] uppercase tracking-wider">
                Fase 1: Motor de Descubrimiento de Red (Network Discovery Scanner)
              </span>
              <h4 className="text-xs font-serif font-bold text-[#141414]">Ping Sweep Concurrente & Identificación SNMP</h4>
              <p className="text-xs text-[#555555] font-serif leading-relaxed">
                1. Implementar un worker en Node.js o Python que reciba un rango CIDR (ej: <code className="font-mono text-[#141414] bg-[#EAE9E5] px-1 py-0.5 rounded-sm">192.168.1.0/24</code>).<br />
                2. Enviar pings ICMP concurrentes con timeout de 300ms a las 254 direcciones utilizando un pool de promesas o asyncio.<br />
                3. A las IPs que respondan positivo (Pong), consultar inmediatamente el OID universal <code className="font-mono text-[#141414] bg-[#EAE9E5] px-1 py-0.5 rounded-sm">sysDescr (.1.3.6.1.2.1.1.1.0)</code> vía SNMP con comunidad estándar <code className="font-mono text-[#141414] bg-[#EAE9E5] px-1 py-0.5 rounded-sm">public</code>.<br />
                4. Analizar la cadena devuelta con un clasificador regex para categorizar automáticamente:
                <br />• "Cisco IOS", "ArubaOS", "RouterOS" → <strong>switch_router</strong>
                <br />• "Linux", "Windows Server" → <strong>server_pc</strong>
                <br />• "Grandstream", "Cisco IP Phone", "Yealink" → <strong>ip_phone</strong>
                <br />• "LaserJet", "Ricoh", "Brother", "Kyocera" → <strong>printer</strong>
                <br />• "Smart-UPS", "APC", "Eaton", "Liebert" → <strong>ups</strong>
              </p>
            </div>

            {/* Step 2 */}
            <div className="border-l-2 border-[#141414] pl-3.5 space-y-1.5">
              <span className="text-[11px] font-mono font-bold text-[#141414] uppercase tracking-wider">
                Fase 2: Motor de Sondeo Recurrente (Polling Scheduler con Workers)
              </span>
              <h4 className="text-xs font-serif font-bold text-[#141414]">Cola de Tareas en Memoria o Redis</h4>
              <p className="text-xs text-[#555555] font-serif leading-relaxed">
                1. Crear un bucle de programación temporal (cron / setInterval) que encole cada 30 segundos una tarea de sondeo por dispositivo activo.<br />
                2. Para cada dispositivo según su tipo registrado:
                <br />• <strong>Switches:</strong> OID ifTable / ifXTable para consultar contadores de bytes (Octets IN/OUT) y estado de puertos.
                <br />• <strong>Servidores:</strong> OID HOST-RESOURCES-MIB (hrProcessorLoad, hrStorageUsed) o agente SSH/Prometheus exporter.
                <br />• <strong>Impresoras:</strong> Printer-MIB (prtMarkerSuppliesLevel / MaxLevel) para calcular el porcentaje de tóner y prtAlertCode para atascos.
                <br />• <strong>UPS:</strong> UPS-MIB (upsBatteryStatus, upsSecondsOnBattery, upsEstimatedChargeRemaining).
              </p>
            </div>

            {/* Step 3 */}
            <div className="border-l-2 border-[#141414] pl-3.5 space-y-1.5">
              <span className="text-[11px] font-mono font-bold text-[#141414] uppercase tracking-wider">
                Fase 3: Motor de Evaluación de Umbrales & Servidor WebSocket
              </span>
              <h4 className="text-xs font-serif font-bold text-[#141414]">Detección de Anomalías y Notificación Instantánea</h4>
              <p className="text-xs text-[#555555] font-serif leading-relaxed">
                1. Con cada muestra de telemetría recibida por el backend, comparar el valor numérico contra la tabla de <code className="font-mono text-[#141414] bg-[#EAE9E5] px-1 py-0.5 rounded-sm">alert_rules</code>.<br />
                2. Aplicar filtro de histéresis (mínimo 2 ciclos consecutivos por encima del umbral) para evitar falsos positivos por picos transitorios.<br />
                3. Al dispararse una alerta crítica, emitir un payload JSON por WebSocket a todos los navegadores conectados:
                <br /><code className="font-mono text-[#141414] bg-[#EAE9E5] px-1 py-0.5 rounded-sm">io.emit('network_alert', &#123; deviceId, title, severity: 'critical', timestamp &#125;)</code>
              </p>
            </div>

            {/* Step 4 */}
            <div className="border-l-2 border-[#141414] pl-3.5 space-y-1.5">
              <span className="text-[11px] font-mono font-bold text-[#141414] uppercase tracking-wider">
                Fase 4: Integración con Frontend React + Vite
              </span>
              <h4 className="text-xs font-serif font-bold text-[#141414]">Consumo de Métricas y Visualización Responsiva</h4>
              <p className="text-xs text-[#555555] font-serif leading-relaxed">
                1. Conectar la interfaz web mediante React Context y Recharts para refrescar automáticamente la matriz de puertos, latencias y contadores sin recargar la página.<br />
                2. Proveer paneles de filtrado por categoría y diagnósticos interactivos como los presentes en este MVP.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
