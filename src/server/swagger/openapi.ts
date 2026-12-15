export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'School ERP - Attendance Correction Workflow API',
    version: '1.0.0',
    description:
      'Multi-tenant School ERP API for attendance correction requests and principal approvals. Enforces server-side school isolation, role-based access control (RBAC), teacher class assignments, atomic decision transitions, and immutable audit logging.',
  },
  servers: [
    {
      url: '/',
      description: 'Current server',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health check' },
    { name: 'Auth', description: 'Authentication & seeded demo accounts' },
    { name: 'Attendance', description: 'Class & submitted attendance queries' },
    { name: 'Corrections', description: 'Attendance correction workflow & audit log' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Obtain a JWT from POST /api/auth/login and pass as Bearer token',
      },
    },
    schemas: {
      AttendanceStatus: {
        type: 'string',
        enum: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'],
      },
      CorrectionStatus: {
        type: 'string',
        enum: ['PENDING', 'APPROVED', 'REJECTED'],
      },
      UserRole: {
        type: 'string',
        enum: ['TEACHER', 'PRINCIPAL'],
      },
      AuthenticatedUser: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'user-oak-t1' },
          schoolId: { type: 'string', example: 'school-oakridge' },
          schoolName: { type: 'string', example: 'Oakridge Academy' },
          schoolCode: { type: 'string', example: 'OAK' },
          name: { type: 'string', example: 'Aarav Mehta' },
          email: { type: 'string', format: 'email', example: 'teacher.oak.5a@schoolerp.test' },
          role: { $ref: '#/components/schemas/UserRole' },
        },
      },
      ClassSummary: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'class-oak-5a' },
          schoolId: { type: 'string', example: 'school-oakridge' },
          name: { type: 'string', example: 'Grade 5-A' },
          academicYear: { type: 'string', example: '2026-2027' },
        },
      },
      AttendanceRecordView: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'att-oak-2' },
          schoolId: { type: 'string' },
          classId: { type: 'string' },
          className: { type: 'string' },
          studentId: { type: 'string' },
          studentName: { type: 'string' },
          rollNumber: { type: 'string' },
          attendanceDate: { type: 'string', format: 'date', example: '2026-12-14' },
          status: { $ref: '#/components/schemas/AttendanceStatus' },
          submittedByName: { type: 'string' },
          submittedAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          pendingRequestId: { type: 'string', nullable: true },
        },
      },
      CorrectionRequestView: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'req-oak-1' },
          schoolId: { type: 'string' },
          schoolName: { type: 'string' },
          attendanceRecordId: { type: 'string' },
          attendanceDate: { type: 'string', format: 'date' },
          classId: { type: 'string' },
          className: { type: 'string' },
          studentId: { type: 'string' },
          studentName: { type: 'string' },
          rollNumber: { type: 'string' },
          requestedById: { type: 'string' },
          requestedByName: { type: 'string' },
          requestedAt: { type: 'string', format: 'date-time' },
          originalStatus: { $ref: '#/components/schemas/AttendanceStatus' },
          proposedStatus: { $ref: '#/components/schemas/AttendanceStatus' },
          currentAttendanceStatus: { $ref: '#/components/schemas/AttendanceStatus' },
          reason: { type: 'string' },
          status: { $ref: '#/components/schemas/CorrectionStatus' },
          decidedById: { type: 'string', nullable: true },
          decidedByName: { type: 'string', nullable: true },
          decidedAt: { type: 'string', format: 'date-time', nullable: true },
          decisionNote: { type: 'string', nullable: true },
          version: { type: 'integer', example: 1 },
        },
      },
      AuditLogEntry: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          schoolId: { type: 'string' },
          correctionRequestId: { type: 'string' },
          attendanceRecordId: { type: 'string' },
          action: {
            type: 'string',
            enum: ['REQUEST_CREATED', 'REQUEST_APPROVED', 'REQUEST_REJECTED'],
          },
          actorId: { type: 'string' },
          actorName: { type: 'string' },
          actorRole: { $ref: '#/components/schemas/UserRole' },
          fromStatus: { $ref: '#/components/schemas/AttendanceStatus' },
          toStatus: { $ref: '#/components/schemas/AttendanceStatus' },
          note: { type: 'string', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'FORBIDDEN_SCHOOL' },
              message: { type: 'string', example: 'Access denied' },
              details: { type: 'array', items: { type: 'object' } },
            },
          },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        responses: {
          '200': {
            description: 'Service is healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/demo-accounts': {
      get: {
        tags: ['Auth'],
        summary: 'List seeded demo accounts',
        description: 'Returns public metadata for the seeded fictional teacher and principal accounts.',
        responses: {
          '200': {
            description: 'Seeded accounts list',
          },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with email and password',
        description: 'Authenticates user, sets an httpOnly session cookie, and returns a Bearer JWT.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'teacher.oak.5a@schoolerp.test' },
                  password: { type: 'string', example: 'Password123!' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Authenticated successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    user: { $ref: '#/components/schemas/AuthenticatedUser' },
                    token: { type: 'string' },
                  },
                },
              },
            },
          },
          '401': {
            description: 'Invalid credentials',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Sign out and clear session cookie',
        responses: {
          '200': { description: 'Logged out' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get current authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Current user profile',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { user: { $ref: '#/components/schemas/AuthenticatedUser' } },
                },
              },
            },
          },
          '401': { description: 'Unauthorized' },
        },
      },
    },
    '/api/classes': {
      get: {
        tags: ['Attendance'],
        summary: 'List classes accessible to the authenticated user',
        description: 'Teachers see only their assigned classes; principals see all classes in their school.',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'List of accessible classes',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    classes: { type: 'array', items: { $ref: '#/components/schemas/ClassSummary' } },
                  },
                },
              },
            },
          },
          '401': { description: 'Unauthorized' },
        },
      },
    },
    '/api/classes/{classId}/attendance': {
      get: {
        tags: ['Attendance'],
        summary: 'List submitted attendance entries for a class',
        description: 'Enforces school isolation and teacher class assignment on the server.',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'classId',
            in: 'path',
            required: true,
            schema: { type: 'string', example: 'class-oak-5a' },
          },
          {
            name: 'date',
            in: 'query',
            required: false,
            schema: { type: 'string', format: 'date', example: '2026-12-14' },
          },
        ],
        responses: {
          '200': {
            description: 'Submitted attendance entries',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    records: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/AttendanceRecordView' },
                    },
                  },
                },
              },
            },
          },
          '403': {
            description: 'Forbidden (wrong school or unassigned class)',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
          '404': { description: 'Class not found' },
        },
      },
    },
    '/api/corrections': {
      get: {
        tags: ['Corrections'],
        summary: 'List correction requests scoped by school and role',
        description: 'Principals see their school queue; teachers see requests for their assigned classes.',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'status',
            in: 'query',
            required: false,
            schema: { $ref: '#/components/schemas/CorrectionStatus' },
          },
        ],
        responses: {
          '200': {
            description: 'List of correction requests',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    requests: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/CorrectionRequestView' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Corrections'],
        summary: 'Submit an attendance correction request (Teacher only)',
        description: 'Creates a PENDING correction request and an audit log entry. Enforces school, role, and class assignment.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['attendanceRecordId', 'proposedStatus', 'reason'],
                properties: {
                  attendanceRecordId: { type: 'string', example: 'att-oak-2' },
                  proposedStatus: { $ref: '#/components/schemas/AttendanceStatus' },
                  reason: { type: 'string', minLength: 5, example: 'Bus arrived late; marked present by homeroom.' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Correction request created',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { request: { $ref: '#/components/schemas/CorrectionRequestView' } },
                },
              },
            },
          },
          '400': { description: 'Validation error or proposed status equals current status' },
          '403': { description: 'Forbidden (role, school, or unassigned class)' },
          '409': { description: 'A pending correction request already exists for this entry' },
        },
      },
    },
    '/api/corrections/{id}/audit': {
      get: {
        tags: ['Corrections'],
        summary: 'Get correction request details and immutable audit trail',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'req-oak-1' } },
        ],
        responses: {
          '200': {
            description: 'Request and audit log entries',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    request: { $ref: '#/components/schemas/CorrectionRequestView' },
                    auditTrail: { type: 'array', items: { $ref: '#/components/schemas/AuditLogEntry' } },
                  },
                },
              },
            },
          },
          '403': { description: 'Forbidden' },
          '404': { description: 'Not found' },
        },
      },
    },
    '/api/corrections/{id}/decide': {
      post: {
        tags: ['Corrections'],
        summary: 'Approve or reject a pending correction request (Principal only)',
        description:
          'Atomically transitions a PENDING request to APPROVED or REJECTED, writes one decision audit record, and updates attendance only on approval. Repeated or competing decisions return 409 Conflict.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'req-oak-1' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['action'],
                properties: {
                  action: { type: 'string', enum: ['APPROVE', 'REJECT'] },
                  decisionNote: { type: 'string', example: 'Verified with front office late slip.' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Decision recorded atomically',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    request: { $ref: '#/components/schemas/CorrectionRequestView' },
                    attendanceUpdated: { type: 'boolean' },
                  },
                },
              },
            },
          },
          '403': { description: 'Forbidden (not a principal or different school)' },
          '404': { description: 'Correction request not found' },
          '409': {
            description: 'Conflict — request already decided (repeated or competing decision)',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },
  },
} as const;
