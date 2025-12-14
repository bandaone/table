import axios from 'axios';
import type { Course, Group, Lecturer, Room, Department, ApiResponse, DepartmentStats, GlobalStats, Issue, TimetableStatus, TimetableEvent } from '../types';
import { convertSnakeToCamel } from '../utils/caseConversion';

export const api = axios.create({
  baseURL: '/api', // Backend mounts all routes under /api
});

async function unwrap<T>(p: Promise<import('axios').AxiosResponse<ApiResponse<T>>>): Promise<T> {
  const res = await p;
  
  // Ensure we always have a response with data property
  if (!res.data) {
    throw new Error('Invalid API response structure');
  }

  // If the response has a data property that's an ApiResponse
  if ('data' in res.data) {
    const responseData = res.data as ApiResponse<T>;
    const transformedData = convertSnakeToCamel(responseData.data);
    return transformedData;
  }

  // Handle array responses
  if (Array.isArray(res.data)) {
    return convertSnakeToCamel(res.data) as T;
  }

  // Handle plain object responses by converting keys to camelCase
  if (res.data !== null && typeof res.data === 'object') {
    return convertSnakeToCamel(res.data) as T;
  }

  // Handle null/undefined for array types
  if (res.data === null || res.data === undefined) {
    // If T is an array type, return empty array
    if (Array.isArray([])) {
      return [] as unknown as T;
    }
  }

  // Return whatever data we got
  return res.data as T;
}

export const apiService = {
  courses: {
    getAll: async () => {
      const list = await unwrap(api.get<ApiResponse<any[]>>('/entities/courses')) as any[];
      // Normalize relation id fields to the UI's expected shape
      return (list || []).map((c: any) => ({
        ...c,
        lecturers: Array.isArray(c.lecturers)
          ? c.lecturers
          : Array.isArray(c.lecturerIds)
          ? c.lecturerIds
          : Array.isArray(c.lecturer_ids)
          ? c.lecturer_ids
          : [],
        groups: Array.isArray(c.groups)
          ? c.groups
          : Array.isArray(c.groupIds)
          ? c.groupIds
          : Array.isArray(c.group_ids)
          ? c.group_ids
          : [],
      })) as Course[];
    },
    create: async (data: Partial<Course>) => {
      const c = (await unwrap(api.post<ApiResponse<any>>('/entities/courses', data))) as any;
      return ({
        ...c,
        lecturers: Array.isArray(c.lecturers)
          ? c.lecturers
          : Array.isArray(c.lecturerIds)
          ? c.lecturerIds
          : Array.isArray(c.lecturer_ids)
          ? c.lecturer_ids
          : [],
        groups: Array.isArray(c.groups)
          ? c.groups
          : Array.isArray(c.groupIds)
          ? c.groupIds
          : Array.isArray(c.group_ids)
          ? c.group_ids
          : [],
      }) as Course;
    },
    update: async (id: number, data: Partial<Course>) => {
      const c = (await unwrap(api.put<ApiResponse<any>>(`/entities/courses/${id}`, data))) as any;
      return ({
        ...c,
        lecturers: Array.isArray(c.lecturers)
          ? c.lecturers
          : Array.isArray(c.lecturerIds)
          ? c.lecturerIds
          : Array.isArray(c.lecturer_ids)
          ? c.lecturer_ids
          : [],
        groups: Array.isArray(c.groups)
          ? c.groups
          : Array.isArray(c.groupIds)
          ? c.groupIds
          : Array.isArray(c.group_ids)
          ? c.group_ids
          : [],
      }) as Course;
    },
    delete: async (id: number) => await unwrap(api.delete<ApiResponse<void>>(`/entities/courses/${id}`)),
  },
  groups: {
    getAll: async () => await unwrap(api.get<ApiResponse<Group[]>>('/entities/groups')),
    getAllForCourses: async () => await unwrap(api.get<ApiResponse<Group[]>>('/entities/groups/all')),
    create: async (data: Partial<Group>) => await unwrap(api.post<ApiResponse<Group>>('/entities/groups', data)),
    update: async (id: number, data: Partial<Group>) => await unwrap(api.put<ApiResponse<Group>>(`/entities/groups/${id}`, data)),
    delete: async (id: number) => await unwrap(api.delete<ApiResponse<void>>(`/entities/groups/${id}`)),
  },
  lecturers: {
    getAll: async () => await unwrap(api.get<ApiResponse<Lecturer[]>>('/entities/lecturers')),
    create: async (data: Partial<Lecturer>) => await unwrap(api.post<ApiResponse<Lecturer>>('/entities/lecturers', data)),
    update: async (id: number, data: Partial<Lecturer>) => await unwrap(api.put<ApiResponse<Lecturer>>(`/entities/lecturers/${id}`, data)),
    delete: async (id: number) => await unwrap(api.delete<ApiResponse<void>>(`/entities/lecturers/${id}`)),
    bulkCreate: async (rows: Array<{ name: string; department?: string }>) =>
      await unwrap(api.post<ApiResponse<{ created: Lecturer[]; errors: Array<{ index: number; name?: string; message: string }> }>>('/entities/lecturers/bulk', rows)),
  },
  rooms: {
    getAll: async () => await unwrap(api.get<ApiResponse<Room[]>>('/entities/rooms')),
    create: async (data: Partial<Room>) => await unwrap(api.post<ApiResponse<Room>>('/entities/rooms', data)),
    update: async (id: number, data: Partial<Room>) => await unwrap(api.put<ApiResponse<Room>>(`/entities/rooms/${id}`, data)),
    delete: async (id: number) => await unwrap(api.delete<ApiResponse<void>>(`/entities/rooms/${id}`)),
  },
  users: {
    getAll: async () => await unwrap(api.get<ApiResponse<any[]>>('/auth/users')),
    create: async (data: { username: string; password: string; role: string; department?: string | null }) => 
      await unwrap(api.post<ApiResponse<any>>('/auth/users', data)),
    delete: async (id: number) => await unwrap(api.delete<ApiResponse<void>>(`/auth/users/${id}`)),
  },
  departments: {
    getAll: async () => await unwrap(api.get<ApiResponse<Department[]>>('/departments')),
    getStats: async (code: string) => {
      const raw = await unwrap(api.get<ApiResponse<any>>(`/departments/${code}/stats`)) as any;
      const validation = await unwrap(api.get<ApiResponse<{ status: string; issues: string[] }>>(`/departments/${code}/validate`)) as any;
      const issues: string[] = Array.isArray(validation?.issues) ? validation.issues : [];
      const stats: DepartmentStats = {
        coursesCount: raw?.courses_count ?? raw?.coursesCount ?? 0,
        groupsCount: raw?.groups_count ?? raw?.groupsCount ?? 0,
        lecturersCount: raw?.lecturers_count ?? raw?.lecturersCount ?? 0,
        validationStatus: {
          courses: !issues.some(i => /Course .* has no (lecturer|group) assigned/i.test(i)),
          groups: !issues.some(i => /Group .* has invalid size/i.test(i)),
          lecturers: !issues.some(i => /Course .* has no lecturer assigned/i.test(i)),
          labs: !issues.some(i => /Lab/i.test(i)),
        },
      };
      return stats;
    },
    validate: async (code: string) =>
      await unwrap(api.get<ApiResponse<{ status: string; issues: string[] }>>(`/departments/${code}/validate`)),
  },
  stats: {
    getGlobal: async () => {
      const raw = await unwrap(api.get<ApiResponse<any>>('/stats/global')) as any;
      const result: GlobalStats = {
        roomsCount: typeof raw?.rooms_count === 'number' ? raw.rooms_count : (typeof raw?.roomsCount === 'number' ? raw.roomsCount : 0),
        departmentsCount: typeof raw?.departments_count === 'number' ? raw.departments_count : (typeof raw?.departmentsCount === 'number' ? raw.departmentsCount : 0),
        timetableStatus: typeof raw?.timetable_status === 'string' ? raw.timetable_status : (typeof raw?.timetableStatus === 'string' ? raw.timetableStatus : 'Not Generated'),
        resourceUtilization: {
          rooms: (raw?.resource_utilization?.rooms ?? raw?.rooms_utilization ?? 0),
          labs: (raw?.resource_utilization?.labs ?? raw?.labs_utilization ?? 0),
          equipment: (raw?.resource_utilization?.equipment ?? raw?.equipment_utilization ?? 0),
        },
        issues: Array.isArray(raw?.issues) ? raw.issues : [],
      };
      return result;
    },
    getGlobalIssues: async () => {
      const obj = await unwrap(api.get<ApiResponse<{ issues: Issue[] }>>('/stats/issues')) as any;
      return (obj?.issues ?? []) as Issue[];
    },
  },
  timetable: {
    getGlobal: async () => await unwrap(api.get<ApiResponse<{ events: TimetableEvent[] }>>('/timetable/events')),
    getDepartment: async (department: string) => await unwrap(api.get<ApiResponse<{ events: TimetableEvent[] }>>(`/timetable/department/${department}`)),
    generate: async () => await unwrap(api.post<ApiResponse<void>>('/timetable/generate', { version_name: 'auto' })),
    getProgress: async () => await unwrap(api.get<ApiResponse<{ progress: number }>>('/timetable/progress')),
    getStatus: async () => await unwrap(api.get<ApiResponse<TimetableStatus>>('/timetable/status')),
    getValidation: async () => {
      const raw = await unwrap(api.get<ApiResponse<any>>('/timetable/validation')) as any;
      return Array.isArray(raw) ? raw : (Array.isArray(raw?.issues) ? raw.issues : []);
    },
    publish: async (versionId: number) => await unwrap(api.post<ApiResponse<{ message: string }>>(`/timetable/publish/${versionId}`)),
  },
};