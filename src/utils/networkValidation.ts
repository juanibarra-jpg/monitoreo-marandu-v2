/**
 * Network Syntax Validators for IP, CIDR Ranges, and SNMP Community Strings
 * Adheres to RFC 791 (IPv4), RFC 4632 (CIDR), RFC 1157 (SNMPv1), and RFC 1901 (SNMPv2c)
 */

export interface IpValidationResult {
  isValid: boolean;
  type: 'cidr' | 'single' | 'range' | 'unknown';
  cleanedInput: string;
  error?: string;
  warning?: string;
  baseIp?: string;
  cidrMask?: number;
  netmask?: string;
  networkAddress?: string;
  broadcastAddress?: string;
  estimatedHosts?: number;
}

export interface SnmpCommunityValidationResult {
  isValid: boolean;
  community: string;
  error?: string;
  warning?: string;
  length: number;
  isDefault: boolean;
  securityLevel: 'standard' | 'default_insecure' | 'custom_secure';
}

export interface ScanFormValidationResult {
  isValid: boolean;
  ipResult: IpValidationResult;
  snmpResult: SnmpCommunityValidationResult;
  errors: string[];
  warnings: string[];
}

/**
 * Validates a single IPv4 octet string (0 - 255)
 */
function isValidOctet(octetStr: string): boolean {
  if (!/^\d+$/.test(octetStr)) return false;
  // Disallow leading zeroes like "01" or "005", but allow "0"
  if (octetStr.length > 1 && octetStr.startsWith('0')) return false;
  const num = parseInt(octetStr, 10);
  return num >= 0 && num <= 255;
}

/**
 * Calculate netmask dotted decimal string from CIDR prefix (e.g. 24 -> 255.255.255.0)
 */
function cidrToNetmask(prefix: number): string {
  const mask = ~((1 << (32 - prefix)) - 1);
  return [
    (mask >>> 24) & 255,
    (mask >>> 16) & 255,
    (mask >>> 8) & 255,
    mask & 255
  ].join('.');
}

/**
 * Validates IP address, CIDR subnet notation, or IP hyphenated range
 */
export function validateIpOrCidr(input: string): IpValidationResult {
  const trimmed = (input || '').trim();

  if (!trimmed) {
    return {
      isValid: false,
      type: 'unknown',
      cleanedInput: '',
      error: 'La dirección IP o rango CIDR no puede estar vacío.'
    };
  }

  // Check for forbidden characters in IP string
  if (/[^\d./\-]/.test(trimmed)) {
    return {
      isValid: false,
      type: 'unknown',
      cleanedInput: trimmed,
      error: 'Caracteres no permitidos en la dirección IP. Use únicamente números, puntos y diagonal CIDR (/).'
    };
  }

  // 1. Hyphenated range: "192.168.1.1-192.168.1.50" or "192.168.1.10-50"
  if (trimmed.includes('-')) {
    const parts = trimmed.split('-');
    if (parts.length !== 2) {
      return {
        isValid: false,
        type: 'range',
        cleanedInput: trimmed,
        error: 'Sintaxis de rango inválida. Formato esperado: 192.168.1.1-192.168.1.50 o 192.168.1.10-50.'
      };
    }

    const startIpStr = parts[0].trim();
    const endStr = parts[1].trim();

    const startOctets = startIpStr.split('.');
    if (startOctets.length !== 4 || !startOctets.every(isValidOctet)) {
      return {
        isValid: false,
        type: 'range',
        cleanedInput: trimmed,
        error: `IP inicial '${startIpStr}' inválida. Debe ser una dirección IPv4 válida (ej. 192.168.1.1).`
      };
    }

    let endLastOctet: number;
    if (endStr.includes('.')) {
      const endOctets = endStr.split('.');
      if (endOctets.length !== 4 || !endOctets.every(isValidOctet)) {
        return {
          isValid: false,
          type: 'range',
          cleanedInput: trimmed,
          error: `IP final '${endStr}' inválida.`
        };
      }
      if (
        endOctets[0] !== startOctets[0] ||
        endOctets[1] !== startOctets[1] ||
        endOctets[2] !== startOctets[2]
      ) {
        return {
          isValid: false,
          type: 'range',
          cleanedInput: trimmed,
          error: 'El rango por guion debe pertenecer a la misma subred /24.'
        };
      }
      endLastOctet = parseInt(endOctets[3], 10);
    } else {
      if (!isValidOctet(endStr)) {
        return {
          isValid: false,
          type: 'range',
          cleanedInput: trimmed,
          error: `Último octeto '${endStr}' fuera de rango (0-255).`
        };
      }
      endLastOctet = parseInt(endStr, 10);
    }

    const startLastOctet = parseInt(startOctets[3], 10);
    if (startLastOctet > endLastOctet) {
      return {
        isValid: false,
        type: 'range',
        cleanedInput: trimmed,
        error: `El inicio del rango (${startLastOctet}) no puede ser mayor al final (${endLastOctet}).`
      };
    }

    const count = endLastOctet - startLastOctet + 1;
    return {
      isValid: true,
      type: 'range',
      cleanedInput: trimmed,
      baseIp: startIpStr,
      estimatedHosts: count,
      warning: count > 100 ? `Rango de ${count} hosts: el escaneo tomará unos segundos.` : undefined
    };
  }

  // 2. CIDR notation: "192.168.1.0/24"
  if (trimmed.includes('/')) {
    const [baseIp, maskStr] = trimmed.split('/');

    if (!baseIp || !maskStr) {
      return {
        isValid: false,
        type: 'cidr',
        cleanedInput: trimmed,
        error: 'Sintaxis CIDR incompleta. Formato esperado: 192.168.1.0/24.'
      };
    }

    const octets = baseIp.split('.');
    if (octets.length !== 4) {
      return {
        isValid: false,
        type: 'cidr',
        cleanedInput: trimmed,
        error: `La dirección base '${baseIp}' tiene ${octets.length} octetos. Se requieren exactamente 4 (IPv4).`
      };
    }

    for (let i = 0; i < octets.length; i++) {
      if (!isValidOctet(octets[i])) {
        return {
          isValid: false,
          type: 'cidr',
          cleanedInput: trimmed,
          error: `El octeto ${i + 1} ('${octets[i]}') no es válido. Debe ser un entero entre 0 y 255 sin ceros iniciales.`
        };
      }
    }

    if (!/^\d+$/.test(maskStr)) {
      return {
        isValid: false,
        type: 'cidr',
        cleanedInput: trimmed,
        error: `La máscara CIDR '/${maskStr}' no es numérica.`
      };
    }

    const mask = parseInt(maskStr, 10);
    if (mask < 16 || mask > 32) {
      return {
        isValid: false,
        type: 'cidr',
        cleanedInput: trimmed,
        error: `Máscara CIDR '/${mask}' fuera de límites. Para escaneo en red local se permite entre /16 y /32 (/24 es estándar).`
      };
    }

    const netmask = cidrToNetmask(mask);
    const totalPotentialHosts = Math.pow(2, 32 - mask);
    const usableHosts = mask === 32 ? 1 : mask === 31 ? 2 : Math.max(0, totalPotentialHosts - 2);

    let warning: string | undefined;
    if (mask < 24) {
      warning = `Subred amplia (/${mask}). El colector escaneará concurrentemente el primer bloque de 254 hosts para preservar rendimiento.`;
    }

    // Calculate network address
    const octetNums = octets.map(Number);
    const netmaskOctets = netmask.split('.').map(Number);
    const networkOctets = octetNums.map((o, idx) => o & netmaskOctets[idx]);
    const networkAddress = networkOctets.join('.');

    // Calculate broadcast
    const invertedMask = netmaskOctets.map(m => 255 - m);
    const broadcastOctets = networkOctets.map((n, idx) => n | invertedMask[idx]);
    const broadcastAddress = broadcastOctets.join('.');

    return {
      isValid: true,
      type: 'cidr',
      cleanedInput: `${baseIp}/${mask}`,
      baseIp,
      cidrMask: mask,
      netmask,
      networkAddress,
      broadcastAddress,
      estimatedHosts: mask < 24 ? 254 : usableHosts,
      warning
    };
  }

  // 3. Single IP: "192.168.1.1"
  const octets = trimmed.split('.');
  if (octets.length !== 4) {
    return {
      isValid: false,
      type: 'single',
      cleanedInput: trimmed,
      error: `Formato IPv4 inválido: se detectaron ${octets.length} octetos en lugar de 4. (ejemplo: 192.168.1.1)`
    };
  }

  for (let i = 0; i < octets.length; i++) {
    if (!isValidOctet(octets[i])) {
      return {
        isValid: false,
        type: 'single',
        cleanedInput: trimmed,
        error: `El octeto ${i + 1} ('${octets[i]}') no es válido. Debe ser un número entre 0 y 255.`
      };
    }
  }

  // Check special ranges
  let warning: string | undefined;
  if (trimmed.startsWith('127.')) {
    warning = 'Dirección de Loopback local (127.0.0.0/8).';
  } else if (trimmed === '0.0.0.0' || trimmed === '255.255.255.255') {
    return {
      isValid: false,
      type: 'single',
      cleanedInput: trimmed,
      error: `La dirección ${trimmed} es una dirección especial no enrutable para sondeo.`
    };
  }

  return {
    isValid: true,
    type: 'single',
    cleanedInput: trimmed,
    baseIp: trimmed,
    estimatedHosts: 1,
    warning
  };
}

/**
 * Validates an SNMP Community String (RFC 1157 / RFC 1901)
 *
 * Rules:
 * - Must not be empty.
 * - Length: 1 to 32 characters (standard maximum for telecom switches & routers).
 * - Characters allowed: Printable ASCII letters (a-z, A-Z), digits (0-9), and safe punctuation (_ - . @ $).
 * - No whitespaces, control characters, quotes or shell metacharacters.
 */
export function validateSnmpCommunity(community: string): SnmpCommunityValidationResult {
  const raw = community ?? '';
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return {
      isValid: false,
      community: '',
      length: 0,
      isDefault: false,
      securityLevel: 'default_insecure',
      error: 'La comunidad SNMP no puede estar vacía.'
    };
  }

  // Check for internal whitespace
  if (/\s/.test(trimmed)) {
    return {
      isValid: false,
      community: trimmed,
      length: trimmed.length,
      isDefault: false,
      securityLevel: 'default_insecure',
      error: 'La comunidad SNMP no puede contener espacios en blanco.'
    };
  }

  // Length check (1 to 32 chars)
  if (trimmed.length > 32) {
    return {
      isValid: false,
      community: trimmed,
      length: trimmed.length,
      isDefault: false,
      securityLevel: 'default_insecure',
      error: `Longitud excedida (${trimmed.length} caracteres). El estándar SNMP admite hasta 32 caracteres.`
    };
  }

  // Check forbidden shell/special characters
  // Disallow ; & | ` $ ( ) < > " ' \ [ ] { } * ? ~ ! ^
  const validPattern = /^[a-zA-Z0-9_\-\.\@\$]+$/;
  if (!validPattern.test(trimmed)) {
    return {
      isValid: false,
      community: trimmed,
      length: trimmed.length,
      isDefault: false,
      securityLevel: 'default_insecure',
      error: 'Caracteres no válidos. Solo se admiten letras, números y los símbolos seguros: guion (-), guion bajo (_), punto (.), arroba (@) y dólar ($).'
    };
  }

  // Check common defaults
  const isDefault = trimmed.toLowerCase() === 'public' || trimmed.toLowerCase() === 'private';
  let warning: string | undefined;
  let securityLevel: SnmpCommunityValidationResult['securityLevel'] = 'custom_secure';

  if (trimmed.toLowerCase() === 'public') {
    warning = "Comunidad por defecto 'public' (RFC 1157). Recomendada para sondeo de solo lectura (RO) estándar.";
    securityLevel = 'default_insecure';
  } else if (trimmed.toLowerCase() === 'private') {
    warning = "Advertencia: 'private' se asocia usualmente a permisos de lectura y escritura (RW) en agentes SNMP.";
    securityLevel = 'default_insecure';
  } else {
    securityLevel = 'custom_secure';
  }

  return {
    isValid: true,
    community: trimmed,
    length: trimmed.length,
    isDefault,
    securityLevel,
    warning
  };
}

/**
 * Validates the complete scan form before allowing real network communication
 */
export function validateScanForm(cidr: string, community: string): ScanFormValidationResult {
  const ipResult = validateIpOrCidr(cidr);
  const snmpResult = validateSnmpCommunity(community);

  const errors: string[] = [];
  const warnings: string[] = [];

  if (!ipResult.isValid && ipResult.error) {
    errors.push(`Error en IP/CIDR: ${ipResult.error}`);
  }
  if (ipResult.warning) {
    warnings.push(`Aviso IP/CIDR: ${ipResult.warning}`);
  }

  if (!snmpResult.isValid && snmpResult.error) {
    errors.push(`Error en Comunidad SNMP: ${snmpResult.error}`);
  }
  if (snmpResult.warning) {
    warnings.push(`Aviso SNMP: ${snmpResult.warning}`);
  }

  return {
    isValid: ipResult.isValid && snmpResult.isValid,
    ipResult,
    snmpResult,
    errors,
    warnings
  };
}
