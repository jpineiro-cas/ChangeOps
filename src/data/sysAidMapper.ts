import { ChangeClassification, ChangeTicket } from '../types/change';

const PROCESS_MANAGERS: Record<string, string> = {
  '15053': 'Anne Loos',
  '16079': 'Barbara-Ann Fox',
  '11790': 'Elmos Woods',
  '11523': 'Jose Pineiro',
  '14154': 'Jose Rodriguez',
  '687': 'John Varadi',
  '11808': 'Kemar Ferguson',
  '14311': 'Kevin White',
  '10932': 'Marcy Altman',
  '16146': 'Mike Quallet',
  '729': 'Paul Chacko',
  '15169': 'Samuel Mattson',
  '10952': 'Thomas Backman',
  '15785': 'Yanil Mena',
  '14145': 'Yleana Torres',
  '23151': 'Ezenwa Onwumere',
  '23223': 'Ganesh Ravalkol',
  '21846': 'Isaac Gonzalez',
  '22879': 'Jacques Pierre',
  '16647': 'Salvatore Mercadante',
};

const ADMIN_GROUPS: Record<string, string> = {
  '4231': 'Business Solutions',
  '4252': 'Custom Computer',
  '4253': 'CyberSecurity',
  '4219': 'Health Applications',
  '4258': 'Information Technology',
  '4246': 'Infrastructure Purchase',
  '4257': 'IT Directors',
  '4255': 'IT Project Management',
  '4224': 'IT Purchasing',
  '4223': 'Network',
  '1': 'Support',
  '4222': 'Sys Admin',
  '4220': 'Technicians',
};

const STATUS_LABELS: Record<string, string> = {
  '1': 'New',
  '2': 'In Progress',
  '18': 'Change opened and being analyzed',
  '19': 'Change approved',
  '20': 'Change rejected',
  '21': 'Change Completed',
  '24': 'In Implementation',
};

const CLASSIFICATION_LABELS: Record<string, ChangeClassification> = {
  '1': 'Minor',
  '2': 'Significant',
  '3': 'Major',
  '4': 'Proposal',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requiredId(value: unknown, field: string): string {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    String(value).trim() === ''
  ) {
    throw new Error(`SysAid record is missing a valid ${field}.`);
  }
  return String(value);
}

function optionalText(value: unknown, field: string): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  throw new Error(`SysAid record has an invalid ${field}.`);
}

function optionalTimestamp(value: unknown, field: string): string {
  if (value === null || value === undefined || value === '') return '';

  let timestamp: string;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
      throw new Error(`SysAid record has an invalid ${field} timestamp.`);
    }
    timestamp = date.toISOString();
  } else if (typeof value === 'string') {
    timestamp = value;
  } else {
    throw new Error(`SysAid record has an invalid ${field} timestamp.`);
  }

  if (!Number.isFinite(Date.parse(timestamp))) {
    throw new Error(`SysAid record has an invalid ${field} timestamp.`);
  }
  return timestamp;
}

function code(value: unknown, field: string): string {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    String(value).trim() === ''
  ) {
    throw new Error(`SysAid record is missing a valid ${field} code.`);
  }
  return String(value);
}

function mapStatus(value: unknown): string {
  const statusCode = code(value, 'status');
  return STATUS_LABELS[statusCode] ?? `Unknown status (${statusCode})`;
}

function mapClassification(value: unknown): ChangeClassification {
  const classificationCode = code(value, 'changeCategory');
  if (classificationCode === '0') return 'Unknown / not specified';
  return CLASSIFICATION_LABELS[classificationCode] ?? `Unknown classification (${classificationCode})`;
}

function mapDowntime(value: unknown): string {
  const downtimeCode = code(value, 'sr_cust_downtime');
  if (downtimeCode === '1') return 'Yes';
  if (downtimeCode === '2') return 'No';
  if (downtimeCode === '0') return 'Unknown / not specified';
  return `Unknown downtime (${downtimeCode})`;
}

function mapUserId(value: unknown, field: string): string {
  if (value === null || value === undefined || value === '') return `Unassigned`;
  const id = requiredId(value, field);
  return PROCESS_MANAGERS[id] ?? `Unmapped user (${id})`;
}

function mapAdminGroup(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Unknown admin group';
  const id = requiredId(value, 'assignedGroup');
  return ADMIN_GROUPS[id] ?? `Unmapped SysAid group (${id})`;
}

export function mapSysAidRecord(value: unknown): ChangeTicket {
  if (!isRecord(value)) {
    throw new Error('SysAid returned an invalid service record.');
  }

  const ticketNumber = requiredId(value.id, 'id');
  const sysAidType = value.srType;
  if (sysAidType !== undefined && String(sysAidType) !== '4') {
    throw new Error(`SysAid record ${ticketNumber} is not a change ticket.`);
  }

  return {
    id: `sysaid-${ticketNumber}`,
    ticketNumber,
    status: mapStatus(value.status),
    actionItemAssignees: '',
    title: optionalText(value.title, 'title'),
    startTime: optionalTimestamp(value.sr_cust_fac_wt_start, 'start time'),
    endTime: optionalTimestamp(value.sr_cust_fac_wt_end, 'end time'),
    expectedDowntime: mapDowntime(value.sr_cust_downtime),
    classification: mapClassification(value.changeCategory),
    processManager: mapUserId(value.assignee, 'assignee'),
    description: optionalText(value.description, 'description'),
    adminGroup: mapAdminGroup(value.assignedGroup),
    category: optionalText(value.primaryCategory, 'primaryCategory'),
    subCategory: optionalText(value.secondaryCategory, 'secondaryCategory'),
    thirdLevelCategory: optionalText(value.thirdLevelCategory, 'thirdLevelCategory'),
    requestUser: mapUserId(value.requestUser, 'requestUser'),
    requestTime: optionalTimestamp(value.insertTime, 'insert time'),
    submitUser: mapUserId(value.submitUser, 'submitUser'),
    updatedAt: optionalTimestamp(value.updateTime, 'update time'),
  };
}

export function mapSysAidRecords(value: unknown): ChangeTicket[] {
  if (!Array.isArray(value)) {
    throw new Error('SysAid returned an invalid service-record list.');
  }
  return value.map(mapSysAidRecord);
}
