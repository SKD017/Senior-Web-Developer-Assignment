import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { DatabaseSync } from 'node:sqlite';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { createDatabase } from '../server/db/connection.js';
import { DEMO_PASSWORD, seedDatabase } from '../server/db/seed.js';

describe('School ERP Attendance Correction Workflow', () => {
  let db: DatabaseSync;
  let app: ReturnType<typeof createApp>;

  async function loginAs(email: string): Promise<string> {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: DEMO_PASSWORD });
    assert.equal(res.status, 200);
    return res.body.token as string;
  }

  beforeEach(() => {
    db = createDatabase(':memory:');
    seedDatabase(db);
    app = createApp(db);
  });

  afterEach(() => {
    db.close();
  });

  it('rejects unauthenticated access and exposes OpenAPI spec', async () => {
    const unauth = await request(app).get('/api/corrections');
    assert.equal(unauth.status, 401);

    const specRes = await request(app).get('/api-docs.json');
    assert.equal(specRes.status, 200);
    assert.equal(specRes.body.openapi, '3.0.3');
    assert.ok(specRes.body.paths['/api/corrections/{id}/decide']);
  });

  it('enforces school isolation for teachers and principals', async () => {
    const oakTeacherToken = await loginAs('teacher.oak.5a@schoolerp.test');
    const oakPrincipalToken = await loginAs('principal.oakridge@schoolerp.test');

    // Oakridge teacher cannot read Riverview class attendance
    const crossSchoolAtt = await request(app)
      .get('/api/classes/class-riv-6a/attendance')
      .set('Authorization', `Bearer ${oakTeacherToken}`);
    assert.equal(crossSchoolAtt.status, 403);
    assert.equal(crossSchoolAtt.body.error.code, 'FORBIDDEN_SCHOOL');

    // Oakridge teacher cannot submit correction for Riverview attendance
    const crossSchoolReq = await request(app)
      .post('/api/corrections')
      .set('Authorization', `Bearer ${oakTeacherToken}`)
      .send({
        attendanceRecordId: 'att-riv-2',
        proposedStatus: 'PRESENT',
        reason: 'Attempting cross-school modification',
      });
    assert.equal(crossSchoolReq.status, 403);
    assert.equal(crossSchoolReq.body.error.code, 'FORBIDDEN_SCHOOL');

    // Oakridge principal queue only contains Oakridge requests
    const queueRes = await request(app)
      .get('/api/corrections')
      .set('Authorization', `Bearer ${oakPrincipalToken}`);
    assert.equal(queueRes.status, 200);
    const ids = (queueRes.body.requests as Array<{ id: string }>).map((r) => r.id);
    assert.ok(ids.includes('req-oak-1'));
    assert.ok(!ids.includes('req-riv-1'));

    // Oakridge principal cannot decide on Riverview's request
    const crossDecide = await request(app)
      .post('/api/corrections/req-riv-1/decide')
      .set('Authorization', `Bearer ${oakPrincipalToken}`)
      .send({ action: 'APPROVE' });
    assert.equal(crossDecide.status, 403);
    assert.equal(crossDecide.body.error.code, 'FORBIDDEN_SCHOOL');
  });

  it('enforces teacher class assignment isolation within the same school', async () => {
    const oakTeacher5aToken = await loginAs('teacher.oak.5a@schoolerp.test');

    // Assigned to 5-A, not 5-B
    const classesRes = await request(app)
      .get('/api/classes')
      .set('Authorization', `Bearer ${oakTeacher5aToken}`);
    assert.equal(classesRes.status, 200);
    assert.equal(classesRes.body.classes.length, 1);
    assert.equal(classesRes.body.classes[0].id, 'class-oak-5a');

    // Cannot view 5-B attendance
    const att5b = await request(app)
      .get('/api/classes/class-oak-5b/attendance')
      .set('Authorization', `Bearer ${oakTeacher5aToken}`);
    assert.equal(att5b.status, 403);
    assert.equal(att5b.body.error.code, 'FORBIDDEN_CLASS');

    // Cannot submit correction for 5-B attendance
    const req5b = await request(app)
      .post('/api/corrections')
      .set('Authorization', `Bearer ${oakTeacher5aToken}`)
      .send({
        attendanceRecordId: 'att-oak-6',
        proposedStatus: 'LATE',
        reason: 'Trying to edit unassigned class in same school',
      });
    assert.equal(req5b.status, 403);
    assert.equal(req5b.body.error.code, 'FORBIDDEN_CLASS');
  });

  it('enforces role permissions (teacher cannot decide, principal cannot request)', async () => {
    const teacherToken = await loginAs('teacher.oak.5a@schoolerp.test');
    const principalToken = await loginAs('principal.oakridge@schoolerp.test');

    const teacherDecide = await request(app)
      .post('/api/corrections/req-oak-1/decide')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ action: 'APPROVE' });
    assert.equal(teacherDecide.status, 403);
    assert.equal(teacherDecide.body.error.code, 'FORBIDDEN_ROLE');

    const principalCreate = await request(app)
      .post('/api/corrections')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        attendanceRecordId: 'att-oak-2',
        proposedStatus: 'PRESENT',
        reason: 'Principal should not submit teacher request',
      });
    assert.equal(principalCreate.status, 403);
    assert.equal(principalCreate.body.error.code, 'FORBIDDEN_ROLE');
  });

  it('completes a full teacher request and principal approval with audit trail and attendance update', async () => {
    const teacherToken = await loginAs('teacher.oak.5a@schoolerp.test');
    const principalToken = await loginAs('principal.oakridge@schoolerp.test');

    // Teacher creates correction request for att-oak-2 (currently LATE -> PRESENT)
    const createRes = await request(app)
      .post('/api/corrections')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        attendanceRecordId: 'att-oak-2',
        proposedStatus: 'PRESENT',
        reason: 'School bus arrived late; student was excused by front desk.',
      });
    assert.equal(createRes.status, 201);
    const reqId = createRes.body.request.id as string;
    assert.equal(createRes.body.request.originalStatus, 'LATE');
    assert.equal(createRes.body.request.proposedStatus, 'PRESENT');
    assert.equal(createRes.body.request.status, 'PENDING');

    // Principal approves
    const decideRes = await request(app)
      .post(`/api/corrections/${reqId}/decide`)
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        action: 'APPROVE',
        decisionNote: 'Verified with bus delay log.',
      });
    assert.equal(decideRes.status, 200);
    assert.equal(decideRes.body.attendanceUpdated, true);
    assert.equal(decideRes.body.request.status, 'APPROVED');
    assert.equal(decideRes.body.request.currentAttendanceStatus, 'PRESENT');
    assert.equal(decideRes.body.request.decidedById, 'user-oak-principal');
    assert.ok(decideRes.body.request.decidedAt);

    // Verify attendance_records updated in DB
    const attRow = db
      .prepare('SELECT status FROM attendance_records WHERE id = ?')
      .get('att-oak-2') as { status: string };
    assert.equal(attRow.status, 'PRESENT');

    // Verify audit trail has creation + approval
    const auditRes = await request(app)
      .get(`/api/corrections/${reqId}/audit`)
      .set('Authorization', `Bearer ${principalToken}`);
    assert.equal(auditRes.status, 200);
    assert.equal(auditRes.body.auditTrail.length, 2);
    assert.equal(auditRes.body.auditTrail[0].action, 'REQUEST_CREATED');
    assert.equal(auditRes.body.auditTrail[1].action, 'REQUEST_APPROVED');
  });

  it('leaves attendance unchanged when principal rejects a request', async () => {
    const principalToken = await loginAs('principal.oakridge@schoolerp.test');

    const rejectRes = await request(app)
      .post('/api/corrections/req-oak-1/decide')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({
        action: 'REJECT',
        decisionNote: 'No late slip found on file.',
      });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.attendanceUpdated, false);
    assert.equal(rejectRes.body.request.status, 'REJECTED');
    assert.equal(rejectRes.body.request.currentAttendanceStatus, 'ABSENT');

    const attRow = db
      .prepare('SELECT status FROM attendance_records WHERE id = ?')
      .get('att-oak-1') as { status: string };
    assert.equal(attRow.status, 'ABSENT');
  });

  it('prevents repeated decisions and leaves one final outcome and one decision record', async () => {
    const principalToken = await loginAs('principal.oakridge@schoolerp.test');

    const first = await request(app)
      .post('/api/corrections/req-oak-1/decide')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ action: 'APPROVE' });
    assert.equal(first.status, 200);

    const second = await request(app)
      .post('/api/corrections/req-oak-1/decide')
      .set('Authorization', `Bearer ${principalToken}`)
      .send({ action: 'REJECT' });
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'ALREADY_DECIDED');

    const decisionLogs = db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM attendance_audit_logs
         WHERE correction_request_id = 'req-oak-1'
           AND action IN ('REQUEST_APPROVED', 'REQUEST_REJECTED')`
      )
      .get() as { count: number };
    assert.equal(decisionLogs.count, 1);
  });

  it('handles competing concurrent decisions atomically with exactly one winner', async () => {
    const principalToken = await loginAs('principal.oakridge@schoolerp.test');

    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/corrections/req-oak-1/decide')
        .set('Authorization', `Bearer ${principalToken}`)
        .send({ action: 'APPROVE', decisionNote: 'Concurrent approve' }),
      request(app)
        .post('/api/corrections/req-oak-1/decide')
        .set('Authorization', `Bearer ${principalToken}`)
        .send({ action: 'REJECT', decisionNote: 'Concurrent reject' }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const decisionLogs = db
      .prepare(
        `SELECT action
         FROM attendance_audit_logs
         WHERE correction_request_id = 'req-oak-1'
           AND action IN ('REQUEST_APPROVED', 'REQUEST_REJECTED')`
      )
      .all() as Array<{ action: string }>;
    assert.equal(decisionLogs.length, 1);

    const reqRow = db
      .prepare('SELECT status FROM attendance_correction_requests WHERE id = ?')
      .get('req-oak-1') as { status: string };
    const attRow = db
      .prepare('SELECT status FROM attendance_records WHERE id = ?')
      .get('att-oak-1') as { status: string };

    if (reqRow.status === 'APPROVED') {
      assert.equal(attRow.status, 'LATE');
      assert.equal(decisionLogs[0].action, 'REQUEST_APPROVED');
    } else {
      assert.equal(reqRow.status, 'REJECTED');
      assert.equal(attRow.status, 'ABSENT');
      assert.equal(decisionLogs[0].action, 'REQUEST_REJECTED');
    }
  });
});
