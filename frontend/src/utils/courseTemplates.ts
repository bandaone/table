// Suggested shared courses between departments
export const SHARED_COURSE_PATTERNS: Record<string, { departments: string[]; years: number[] }> = {
  'CEE 3311': { departments: ['MEC'], years: [3] },
  'CEE 3312': { departments: ['MEC'], years: [3] },
  'CEE 4311': { departments: ['GEE'], years: [4] },
  'MAT 3110': { departments: ['CEE', 'EEE', 'MEC'], years: [3] },
  'PHY 2110': { departments: [], years: [2] }, // General for year 2
  'ENG 3120': { departments: [], years: [3] }, // General across departments
  'ENG 4129': { departments: [], years: [4] }, // Management course for all
  'EEE 3021': { departments: ['MEC'], years: [3] },
  'MEC 3111': { departments: ['AEN'], years: [3] },
};

export const COURSE_CODE_PATTERNS: Record<string, string[]> = {
  'Agricultural Engineering': ['AGG', 'AGA', 'AGC', 'AEN'],
  'Civil and Environmental Engineering': ['CEE', 'GGY', 'GEO'],
  'Electrical and Electronic Engineering': ['EEE', 'ELT'],
  'Mechanical Engineering': ['MEC', 'MEM'],
  'Geomatic Engineering': ['GEO', 'GGY'],
};

export const getSharedCourseSuggestions = (
  courseCode: string,
  currentDepartment: string
): Array<{ department: string; years: number[] }> => {
  const suggestions = SHARED_COURSE_PATTERNS[courseCode] || { departments: [], years: [] };
  return suggestions.departments
    .filter(dept => dept !== currentDepartment)
    .map(dept => ({ department: dept, years: suggestions.years }));
};

export const validateCourseCode = (
  code: string,
  department: string
): { valid: boolean; message: string } => {
  const prefix = code.split(' ')[0];
  const expectedPrefixes = COURSE_CODE_PATTERNS[department] || [];

  if (!expectedPrefixes.length) {
    return { valid: true, message: 'Department not configured' };
  }

  if (!expectedPrefixes.includes(prefix)) {
    return {
      valid: false,
      message: `Course code prefix "${prefix}" not typical for ${department}. Expected: ${expectedPrefixes.join(', ')}`,
    };
  }

  return { valid: true, message: 'Valid course code' };
};

export const DEPARTMENT_COURSE_TEMPLATES: Record<
  string,
  Record<string, Array<{ code: string; title: string; hours: number; has_lab: boolean }>>
> = {
  'Civil and Environmental Engineering': {
    'Third Year': [
      { code: 'CEE 3311', title: 'Fluid Mechanics I', hours: 4, has_lab: true },
      { code: 'CEE 3312', title: 'Soil Mechanics I', hours: 3, has_lab: true },
      { code: 'CEE 3313', title: 'Structural Analysis I', hours: 4, has_lab: false },
      { code: 'CEE 3314', title: 'Environmental Engineering', hours: 3, has_lab: false },
    ],
    'Fourth Year': [
      { code: 'CEE 4311', title: 'Hydrology', hours: 4, has_lab: false },
      { code: 'CEE 4312', title: 'Foundation Engineering', hours: 3, has_lab: true },
      { code: 'CEE 4313', title: 'Water Supply and Treatment', hours: 3, has_lab: true },
      { code: 'CEE 4314', title: 'Transportation Engineering', hours: 3, has_lab: false },
    ],
    'Fifth Year': [
      { code: 'CEE 5311', title: 'Advanced Hydrology', hours: 4, has_lab: false },
      { code: 'CEE 5312', title: 'Geotechnical Engineering Design', hours: 4, has_lab: false },
    ],
  },
  'Electrical and Electronic Engineering': {
    'Third Year': [
      { code: 'EEE 3021', title: 'Digital Electronics', hours: 3, has_lab: true },
      { code: 'EEE 3022', title: 'Circuit Theory II', hours: 3, has_lab: false },
      { code: 'EEE 3023', title: 'Signals and Systems', hours: 3, has_lab: false },
    ],
    'Fourth Year': [
      { code: 'EEE 4021', title: 'Engineering Electromagnetics', hours: 4, has_lab: false },
      { code: 'EEE 4352', title: 'Electrical Machines', hours: 4, has_lab: true },
      { code: 'EEE 4682', title: 'Communications Principles', hours: 3, has_lab: true },
    ],
    'Fifth Year': [
      { code: 'EEE 5240', title: 'Dynamic Systems and Control', hours: 3, has_lab: true },
      { code: 'EEE 5241', title: 'Power System Analysis', hours: 4, has_lab: false },
    ],
  },
  'Mechanical Engineering': {
    'Third Year': [
      { code: 'MEC 3111', title: 'Thermodynamics I', hours: 3, has_lab: false },
      { code: 'MEC 3211', title: 'Mechanics of Machines', hours: 4, has_lab: true },
      { code: 'MEC 3212', title: 'Fluid Mechanics', hours: 3, has_lab: true },
    ],
    'Fourth Year': [
      { code: 'MEC 4111', title: 'Heat Transfer', hours: 3, has_lab: true },
      { code: 'MEC 4211', title: 'Machine Design', hours: 4, has_lab: false },
      { code: 'MEC 4212', title: 'Hydraulics and Pneumatics', hours: 3, has_lab: true },
    ],
    'Fifth Year': [
      { code: 'MEC 5111', title: 'Advanced Thermodynamics', hours: 4, has_lab: false },
      { code: 'MEC 5211', title: 'Vibration Analysis', hours: 3, has_lab: false },
    ],
  },
  'Agricultural Engineering': {
    'Third Year': [
      { code: 'AEN 3811', title: 'Farm Power', hours: 3, has_lab: true },
      { code: 'AEN 3812', title: 'Soil and Water Conservation', hours: 3, has_lab: true },
      { code: 'AEN 3813', title: 'Agricultural Mechanics', hours: 3, has_lab: false },
    ],
    'Fourth Year': [
      { code: 'AEN 4811', title: 'Agricultural Mechanization', hours: 3, has_lab: true },
      { code: 'AEN 4812', title: 'Farm Machinery and Equipment', hours: 4, has_lab: true },
      { code: 'AEN 4813', title: 'Post-harvest Technology', hours: 3, has_lab: false },
    ],
    'Fifth Year': [
      { code: 'AEN 5811', title: 'Advanced Soil Management', hours: 4, has_lab: false },
      { code: 'AEN 5812', title: 'Irrigation Engineering', hours: 4, has_lab: false },
    ],
  },
  'Geomatic Engineering': {
    'Third Year': [
      { code: 'GEE 3111', title: 'Geodesy', hours: 3, has_lab: true },
      { code: 'GEE 3211', title: 'GIS Fundamentals', hours: 3, has_lab: true },
      { code: 'GEE 3212', title: 'Surveying Methods', hours: 3, has_lab: true },
    ],
    'Fourth Year': [
      { code: 'GEE 4111', title: 'Remote Sensing', hours: 3, has_lab: true },
      { code: 'GEE 4112', title: 'Advanced GIS', hours: 3, has_lab: true },
      { code: 'GEE 4211', title: 'Photogrammetry', hours: 3, has_lab: true },
    ],
    'Fifth Year': [
      { code: 'GEE 5111', title: 'Spatial Analysis', hours: 4, has_lab: true },
      { code: 'GEE 5112', title: 'Geospatial Data Management', hours: 4, has_lab: false },
    ],
  },
};

export const getDepartmentTemplates = (
  department: string
): Record<string, Array<{ code: string; title: string; hours: number; has_lab: boolean }>> => {
  return DEPARTMENT_COURSE_TEMPLATES[department] || {};
};

export const getCommonLabSessions = (courseCode: string): number => {
  // Most labs are 1-2 sessions per week
  const codePrefix = courseCode.split(' ')[0];
  if (['CEE', 'MEC', 'AEN', 'GEE', 'EEE'].includes(codePrefix)) {
    return 1; // Default for engineering labs
  }
  return 0;
};

export const suggestCourseSharing = (
  courseCode: string,
  currentDepartment: string
): Array<{ department: string; year: number }> => {
  const suggestions = getSharedCourseSuggestions(courseCode, currentDepartment);
  return suggestions
    .flatMap(s => s.years.map(year => ({ department: s.department, year })))
    .slice(0, 3); // Limit to 3 suggestions
};
