import assert from 'node:assert/strict';
import test from 'node:test';
import { mapSysAidRecord, mapSysAidRecords } from './sysAidMapper';

const sampleRecord = {
  id: 39446,
  srType: 4,
  status: 19,
  changeCategory: 2,
  title: 'Test change',
  description: 'Description',
  primaryCategory: 'Applications',
  secondaryCategory: 'Deploy',
  thirdLevelCategory: 'Release',
  insertTime: '2025-07-15T01:42:36.000Z',
  updateTime: '2026-01-27T05:22:22.000Z',
  assignedGroup: 4222,
  assignee: 687,
  requestUser: 174,
  submitUser: 292,
  sr_cust_fac_wt_start: '2026-12-17T01:00:00.000Z',
  sr_cust_fac_wt_end: null,
  sr_cust_downtime: 1,
};

test('maps SysAid service records into dashboard tickets', () => {
  const ticket = mapSysAidRecord(sampleRecord);

  assert.equal(ticket.id, 'sysaid-39446');
  assert.equal(ticket.ticketNumber, '39446');
  assert.equal(ticket.status, 'Change approved');
  assert.equal(ticket.classification, 'Significant');
  assert.equal(ticket.expectedDowntime, 'Yes');
  assert.equal(ticket.processManager, 'John Varadi');
  assert.equal(ticket.adminGroup, 'Sys Admin');
  assert.equal(ticket.startTime, '2026-12-17T01:00:00.000Z');
  assert.equal(ticket.endTime, '');
  assert.equal(ticket.category, 'Applications');
  assert.equal(ticket.subCategory, 'Deploy');
  assert.equal(ticket.thirdLevelCategory, 'Release');
  assert.equal(ticket.actionItemAssignees, '');
  assert.equal(ticket.requestUser, 'Unmapped user (174)');
  assert.equal(ticket.submitUser, 'Unmapped user (292)');
});

test('keeps unmapped values explicit and handles unspecified codes', () => {
  const ticket = mapSysAidRecord({
    ...sampleRecord,
    status: 43,
    changeCategory: 0,
    sr_cust_downtime: 0,
    assignee: 174,
    assignedGroup: 9999,
  });

  assert.equal(ticket.status, 'Unknown status (43)');
  assert.equal(ticket.classification, 'Unknown / not specified');
  assert.equal(ticket.expectedDowntime, 'Unknown / not specified');
  assert.equal(ticket.processManager, 'Unmapped user (174)');
  assert.equal(ticket.adminGroup, 'Unmapped SysAid group (9999)');
});

test('converts SysAid epoch-millisecond schedule values to ISO timestamps', () => {
  const startTime = Date.parse('2026-12-17T01:00:00.000Z');
  const ticket = mapSysAidRecord({
    ...sampleRecord,
    sr_cust_fac_wt_start: startTime,
  });

  assert.equal(ticket.startTime, '2026-12-17T01:00:00.000Z');
});

test('rejects malformed or non-change records instead of mapping partial data', () => {
  assert.throws(() => mapSysAidRecords({}), /invalid service-record list/);
  assert.throws(() => mapSysAidRecord({ ...sampleRecord, srType: 1 }), /not a change ticket/);
  assert.throws(() => mapSysAidRecord({ ...sampleRecord, id: null }), /valid id/);
});
