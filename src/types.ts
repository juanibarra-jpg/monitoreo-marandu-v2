export type LocationGroupType = 'nodo' | 'zona';

export interface NetworkLocation {
  id: string;
  name: string;
  groupType: LocationGroupType;
  description?: string;
  createdAt?: string;
}

export type DeviceType =
  | 'router'
  | 'switch'
  | 'generator'
  | 'battery_bank'
  | 'access_point'
  | 'access_control'
  | 'radio_link'
  | 'ont'
  | 'switch_router'
  | 'server_pc'
  | 'ip_phone'
  | 'printer'
  | 'ups'
  | 'onu';

// Perfiles de Disponibilidad para Reglas de Alerta
export type AvailabilityProfile = 
  | 'scheduled_sleep'       // Perfil 1: Modo Descanso Programado (Default para PCs de oficina)
  | 'always_active_24_7'    // Perfil 2: Siempre Activo (24/7 - Crítico)
  | 'occasional_variable';  // Perfil 3: Apagado Ocasional / Variable

export type DeviceStatus = 
  | 'online' 
  | 'warning' 
  | 'critical' 
  | 'offline' 
  | 'modo_descanso' 
  | 'descanso_probable' 
  | 'esperando_encendido'
  | 'maintenance';

export interface PingMetrics {
  currentLatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  packetLossPercent: number;
  jitterMs: number;
  history: { time: string; latency: number; loss: number }[];
}

export interface SwitchPort {
  id: number;
  name: string;
  speed: '100M' | '1G' | '10G' | '25G';
  status: 'up' | 'down' | 'error';
  poeEnabled?: boolean;
  poeWatts?: number;
  vlan: number;
  rxMbps: number;
  txMbps: number;
  errorsRx: number;
  errorsTx: number;
}

export interface SwitchMetrics {
  portsTotal: number;
  portsUp: number;
  totalRxMbps: number;
  totalTxMbps: number;
  backplaneLoadPercent: number;
  temperatureC: number;
  ports: SwitchPort[];
}

export interface ServiceCheck {
  id: string;
  name: string;
  port: number;
  protocol: 'TCP' | 'UDP' | 'HTTP' | 'HTTPS';
  status: 'running' | 'degraded' | 'stopped';
  latencyMs: number;
  uptimePercent: number;
  lastChecked: string;
  details?: string;
}

export interface ServerMetrics {
  cpuUsagePercent: number;
  cpuTempC: number;
  ramUsagePercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  diskUsagePercent: number;
  diskUsedGb: number;
  diskTotalGb: number;
  loadAverage: [number, number, number]; // 1m, 5m, 15m
  services: ServiceCheck[];
}

export interface IpPhoneMetrics {
  sipRegistration: 'registered' | 'unregistered' | 'ringing' | 'in-call';
  extension: string;
  codec: string;
  mosScore: number; // 1.0 - 5.0 Mean Opinion Score
  jitterBufferMs: number;
  pbxServer: string;
  callDurationSeconds?: number;
}

export interface PrinterMetrics {
  blackTonerPercent: number;
  cyanTonerPercent: number;
  magentaTonerPercent: number;
  yellowTonerPercent: number;
  drumLifePercent: number;
  paperTray1Status: 'ok' | 'low' | 'empty';
  paperTray2Status: 'ok' | 'low' | 'empty';
  isJam: boolean;
  pageCountTotal: number;
  pagesToday: number;
  printerState: 'ready' | 'printing' | 'jammed' | 'door_open' | 'offline';
}

export interface UpsMetrics {
  batteryChargePercent: number;
  lineStatus: 'online' | 'on_battery' | 'bypass' | 'fault';
  inputVoltageVac: number;
  outputVoltageVac: number;
  batteryVoltageVdc: number;
  estimatedRuntimeMinutes: number;
  loadPercent: number;
  loadWatts: number;
  temperatureC: number;
}

export interface NetworkDevice {
  id: string;
  name: string;
  hostname: string;
  ipAddress: string;
  macAddress: string;
  type: DeviceType;
  vendor: string;
  model: string;
  location: string;
  locationId?: string;
  locationGroup?: LocationGroupType;
  locationName?: string;
  rackPosition?: string;
  hostedIn?: string;
  snmpVersion: 'v2c' | 'v3';
  status: DeviceStatus;
  uptimeDays: number;
  lastPolled: string;
  ping: PingMetrics;
  
  // Perfiles de Disponibilidad & Modo Descanso
  availabilityProfile?: AvailabilityProfile;
  sleepScheduleEnabled?: boolean;
  sleepScheduleTag?: string;
  sleepStatusNote?: string;

  // Modo Mantenimiento Individual
  isMaintenance?: boolean;
  maintenanceReason?: string;
  maintenanceStartedAt?: string;
  maintenanceTimeoutHours?: number; // 0 = indefinido, 1, 2, 4, 8, 24, etc.
  maintenanceExpiresAt?: string; // ISO timestamp string
  
  // Specific device metrics
  switchMetrics?: SwitchMetrics;
  serverMetrics?: ServerMetrics;
  phoneMetrics?: IpPhoneMetrics;
  printerMetrics?: PrinterMetrics;
  upsMetrics?: UpsMetrics;
}

export type AlertSeverity = 'critical' | 'warning' | 'info';

export type NotificationChannelType = 
  | 'email' 
  | 'webhook' 
  | 'telegram' 
  | 'slack_teams' 
  | 'sms' 
  | 'syslog' 
  | 'sound';

export interface NotificationChannel {
  id: string;
  name: string;
  type: NotificationChannelType;
  enabled: boolean;
  minSeverity: AlertSeverity;
  config: {
    recipients?: string;
    smtpServer?: string;
    smtpPort?: number;
    useTls?: boolean;
    webhookUrl?: string;
    httpMethod?: 'POST' | 'PUT';
    customHeaders?: string;
    headers?: Record<string, string>;
    botToken?: string;
    chatId?: string;
    phoneNumbers?: string;
    syslogHost?: string;
    syslogPort?: number;
    syslogFacility?: string;
    soundTone?: 'chime' | 'alarm' | 'subtle';
    soundVolume?: number; // 0 to 1
  };
  lastDispatchedAt?: string;
  dispatchesCount: number;
}

export interface NotificationDispatchLog {
  id: string;
  channelId: string;
  channelName: string;
  channelType: NotificationChannelType;
  alertTitle: string;
  alertSeverity: AlertSeverity;
  deviceName: string;
  deviceIp: string;
  metricInfo: string;
  timestamp: string;
  status: 'sent' | 'simulated' | 'failed';
  details?: string;
}

export interface AlertRule {
  id: string;
  name: string;
  deviceType: DeviceType | 'all';
  metricKey: string;
  metricLabel?: string;
  condition: '>' | '<' | '==' | '!=' | '>=' | '<=';
  threshold: number | string | boolean;
  unit?: string;
  severity: AlertSeverity;
  enabled: boolean;
  description: string;
  notificationChannelIds?: string[];
}

export interface ActiveAlert {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceIp: string;
  deviceType: DeviceType;
  ruleId?: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  value: string | number | boolean;
  threshold: string | number | boolean;
  timestamp: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  date?: string; // YYYY-MM-DD
  source: string;
  eventType: 'alert_triggered' | 'alert_resolved' | 'device_added' | 'device_offline' | 'state_change' | 'threshold_updated' | 'user_action' | 'system_info' | 'info';
  severity: 'critical' | 'warning' | 'info';
  message: string;
  details?: Record<string, any>;
}

export interface DiscoveredDevice {
  ip: string;
  mac: string;
  hostname?: string;
  suggestedType: DeviceType;
  openPorts: number[];
  vendorGuess: string;
  snmpResponse: boolean;
  latencyMs: number;
}

export type AppTheme = 'marandu' | 'marandu-dark' | 'editorial' | 'cyber' | 'slate' | 'terminal' | 'bauhaus' | 'ubiquiti' | 'glacier';

export interface RealPingResult {
  host: string;
  online: boolean;
  latencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  packetLossPercent: number;
  jitterMs: number;
  rawOutput?: string;
}

export interface RealPortResult {
  port: number;
  open: boolean;
  latencyMs: number;
  serviceName: string;
}

export interface ServerInterfaceInfo {
  name: string;
  ip: string;
  netmask: string;
  cidr?: string;
  isInternal: boolean;
}

export interface TracerouteHop {
  hop: number;
  ip: string;
  hostname?: string;
  latencyMs: number;
  packetLossPercent: number;
  status: 'ok' | 'slow' | 'timeout';
  role?: string;
}

export interface TracerouteResult {
  target: string;
  totalHops: number;
  destinationReached: boolean;
  averageLatencyMs: number;
  hops: TracerouteHop[];
  rawOutput?: string;
}

export interface SnmpDiagnosticResult {
  success: boolean;
  port161Open: boolean;
  sysDescr?: string;
  sysUpTime?: number;
  sysUpTimeString?: string;
  sysName?: string;
  sysLocation?: string;
  community: string;
  version: 'v1' | 'v2c' | 'v3';
  interfacesDiscovered?: number;
  error?: string;
}

export interface QuickDiagnosticResult {
  deviceId?: string;
  deviceName: string;
  deviceIp: string;
  deviceType: DeviceType;
  timestamp: string;
  executionDurationMs: number;
  overallStatus: 'optimal' | 'warning' | 'critical' | 'unreachable';
  summary: string;
  aiAnalysis?: string;
  ping: RealPingResult;
  traceroute: TracerouteResult;
  snmp: SnmpDiagnosticResult;
}

// ==========================================
// Módulo de Reglas de Alerta: Ventanas de Descanso y Feriados
// ==========================================

export type HolidayType = 'feriado' | 'asueto' | 'contingencia' | 'otro';

export interface HolidayEntry {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  type: HolidayType;
  description?: string;
  createdAt?: string;
}

export type SleepWindowPhase = 
  | 'jornada_laboral'     // Lunes a Viernes 07:15 a 13:00 (Monitoreo regular activo, alertas críticas)
  | 'descanso_probable'   // Lunes a Viernes 13:00 a 14:00 (Zona de transición de apagado)
  | 'modo_descanso'       // Lunes a Viernes 14:00 a 07:00 del día siguiente, o 24hs en fines de semana/feriados
  | 'esperando_encendido'; // Lunes a Viernes 07:00 a 07:15 (Tolerancia matutina de despertar)

export interface SleepScheduleConfig {
  enabled: boolean;
  transitionStartTime: string; // "13:00"
  strictSleepStartTime: string; // "14:00"
  wakeTime: string; // "07:00"
  wakeToleranceMinutes: number; // 15 mins (hasta las 07:15)
  weekendSleep24h: boolean;
  
  // Modo Asueto Inesperado (Activación Manual Inmediata en tiempo real)
  unexpectedHolidayActive: boolean;
  unexpectedHolidayDate: string; // YYYY-MM-DD
  unexpectedHolidayReason: string;
  unexpectedHolidayActivatedAt?: string;
  unexpectedHolidayActivatedBy?: string;

  // Calendario de Feriados y Asuetos Programados
  holidays: HolidayEntry[];

  // Herramienta de Simulación de Tiempo (Para pruebas del NOC)
  simulationEnabled: boolean;
  simulatedDateTime?: string; // Formato ISO o "YYYY-MM-DDTHH:mm:ss"
}

export interface SleepScheduleStatus {
  currentPhase: SleepWindowPhase;
  phaseLabel: string;
  isSleepActive: boolean;
  isTransitionActive: boolean;
  isWakeToleranceActive: boolean;
  isWeekend: boolean;
  isHoliday: boolean;
  isUnexpectedHoliday: boolean;
  activeHoliday?: HolidayEntry;
  currentEvaluatedTime: string; // HH:mm:ss
  currentEvaluatedDate: string; // YYYY-MM-DD
  dayOfWeekName: string;
  sleepEnabledDevicesCount: number;
  devicesInSleepCount: number;
  devicesInProbableSleepCount: number;
  devicesWakingCount: number;
  devicesInMaintenanceCount: number;
  profile1Count: number; // Modo Descanso Programado
  profile2Count: number; // Siempre Activo 24/7
  profile3Count: number; // Apagado Ocasional / Variable
  suppressedAlertsCount: number;
}

export type PollingMode = 'auto' | 'manual';


