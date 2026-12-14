import {
  NetworkDevice,
  AlertRule,
  ActiveAlert,
  AuditLog,
  NotificationChannel,
  NotificationDispatchLog
} from './types';

// Empty initial arrays: Elektroi NMS operates strictly on real devices stored in devices.json
export const INITIAL_DEVICES: NetworkDevice[] = [];

export const INITIAL_ALERT_RULES: AlertRule[] = [
  {
    id: 'rule-latency-high',
    name: 'Latencia Crítica RTT (> 100ms)',
    deviceType: 'all',
    metricKey: 'currentLatencyMs',
    metricLabel: 'Latencia RTT (ICMP)',
    condition: '>',
    threshold: 100,
    unit: 'ms',
    severity: 'critical',
    enabled: true,
    description: 'Enviar notificación urgente si la latencia de ping supera los 100ms (degradación severa de enlace).',
    notificationChannelIds: ['chan-email', 'chan-telegram', 'chan-webhook-slack', 'chan-sound']
  },
  {
    id: 'rule-cpu-high',
    name: 'Uso de CPU Excesivo (> 80%)',
    deviceType: 'server_pc',
    metricKey: 'cpuUsagePercent',
    metricLabel: 'Uso de CPU',
    condition: '>',
    threshold: 80,
    unit: '%',
    severity: 'critical',
    enabled: true,
    description: 'Enviar notificación si el consumo de CPU excede el 80% (riesgo de colapso de procesamiento).',
    notificationChannelIds: ['chan-email', 'chan-webhook-slack', 'chan-telegram']
  },
  {
    id: 'rule-ram-high',
    name: 'Memoria RAM Crítica (> 90%)',
    deviceType: 'server_pc',
    metricKey: 'ramUsagePercent',
    metricLabel: 'Uso de Memoria RAM',
    condition: '>',
    threshold: 90,
    unit: '%',
    severity: 'critical',
    enabled: true,
    description: 'Notificar si la memoria RAM libre cae por debajo del 10% (riesgo OOM).',
    notificationChannelIds: ['chan-email', 'chan-webhook-slack']
  },
  {
    id: 'rule-ping-loss',
    name: 'Pérdida de Paquetes ICMP (> 5%)',
    deviceType: 'all',
    metricKey: 'packetLossPercent',
    metricLabel: 'Pérdida de Paquetes',
    condition: '>',
    threshold: 5,
    unit: '%',
    severity: 'warning',
    enabled: true,
    description: 'Posible degradación de enlace, colisión o saturación de búfer de interfaz.',
    notificationChannelIds: ['chan-email', 'chan-webhook-slack', 'chan-syslog']
  },
  {
    id: 'rule-ups-battery',
    name: 'Batería UPS Baja (< 25%)',
    deviceType: 'ups',
    metricKey: 'batteryChargePercent',
    metricLabel: 'Carga de Batería UPS',
    condition: '<',
    threshold: 25,
    unit: '%',
    severity: 'critical',
    enabled: true,
    description: 'Alerta inmediata si el nivel de carga de batería del UPS desciende de 25%.',
    notificationChannelIds: ['chan-email', 'chan-telegram', 'chan-sms', 'chan-sound']
  },
  {
    id: 'rule-ups-line',
    name: 'UPS Funcionando con Batería (Corte AC)',
    deviceType: 'ups',
    metricKey: 'lineStatus',
    metricLabel: 'Estado de Línea Eléctrica',
    condition: '==',
    threshold: 'on_battery',
    unit: '',
    severity: 'warning',
    enabled: true,
    description: 'Indica corte del suministro eléctrico de red comercial o caída de fase.',
    notificationChannelIds: ['chan-email', 'chan-telegram', 'chan-webhook-slack']
  },
  {
    id: 'rule-printer-toner',
    name: 'Tóner Crítico (< 10%)',
    deviceType: 'printer',
    metricKey: 'blackTonerPercent',
    metricLabel: 'Nivel Tóner Negro',
    condition: '<',
    threshold: 10,
    unit: '%',
    severity: 'warning',
    enabled: true,
    description: 'Notificar al equipo de insumos antes de que se agote el tóner negro.',
    notificationChannelIds: ['chan-email']
  },
  {
    id: 'rule-printer-jam',
    name: 'Atasco de Papel en Impresora',
    deviceType: 'printer',
    metricKey: 'isJam',
    metricLabel: 'Sensor de Atasco',
    condition: '==',
    threshold: true,
    unit: '',
    severity: 'critical',
    enabled: true,
    description: 'Detecta sensor de atasco en recorrido de hojas de impresión.',
    notificationChannelIds: ['chan-email', 'chan-webhook-slack']
  }
];

export const INITIAL_NOTIFICATION_CHANNELS: NotificationChannel[] = [
  {
    id: 'chan-email',
    name: 'Centro de Operaciones NOC (Email)',
    type: 'email',
    enabled: true,
    minSeverity: 'warning',
    config: {
      recipients: 'juan.ibarra@marandu.com.ar, noc-guardia@marandu.com.ar',
      smtpServer: 'smtp.marandu.com.ar',
      smtpPort: 587,
      useTls: true
    },
    lastDispatchedAt: 'Sin despachos',
    dispatchesCount: 0
  },
  {
    id: 'chan-webhook-slack',
    name: 'Slack / MS Teams (#alertas-red)',
    type: 'slack_teams',
    enabled: true,
    minSeverity: 'warning',
    config: {
      webhookUrl: 'https://hooks.slack.com/services/T0123/B0456/elektroiNocAlerts789',
      httpMethod: 'POST'
    },
    lastDispatchedAt: 'Sin despachos',
    dispatchesCount: 0
  },
  {
    id: 'chan-telegram',
    name: 'Guardia 24/7 Redes (Telegram Bot)',
    type: 'telegram',
    enabled: true,
    minSeverity: 'critical',
    config: {
      botToken: '6892019481:AAFr4-XXXXXXXXXXXXXX_NOC_BOT',
      chatId: '-1002847291049'
    },
    lastDispatchedAt: 'Sin despachos',
    dispatchesCount: 0
  },
  {
    id: 'chan-sms',
    name: 'Escalación Móvil Urgente (SMS / Twilio)',
    type: 'sms',
    enabled: false,
    minSeverity: 'critical',
    config: {
      phoneNumbers: '+54 376 411-2233, +54 376 499-8877'
    },
    lastDispatchedAt: 'Sin despachos',
    dispatchesCount: 0
  },
  {
    id: 'chan-syslog',
    name: 'SIEM / Syslog Central (UDP 514)',
    type: 'syslog',
    enabled: true,
    minSeverity: 'info',
    config: {
      syslogHost: '192.168.10.50',
      syslogPort: 514
    },
    lastDispatchedAt: 'Sin despachos',
    dispatchesCount: 0
  },
  {
    id: 'chan-sound',
    name: 'Alarma Acústica Consola NOC (Navegador)',
    type: 'sound',
    enabled: true,
    minSeverity: 'critical',
    config: {
      soundTone: 'alarm',
      soundVolume: 0.8
    },
    lastDispatchedAt: 'Sin despachos',
    dispatchesCount: 0
  }
];

export const INITIAL_NOTIFICATION_DISPATCHES: NotificationDispatchLog[] = [];

export const INITIAL_ACTIVE_ALERTS: ActiveAlert[] = [];

export const INITIAL_AUDIT_LOGS: AuditLog[] = [];
